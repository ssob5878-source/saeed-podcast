from playwright.sync_api import sync_playwright
import fitz
import os, shutil, tempfile, threading, json
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
root=Path(__file__).resolve().parent.parent
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}/"
folder=tempfile.TemporaryDirectory()
ar_path=str(Path(folder.name)/"saeed-ar-test.pdf")
en_path=str(Path(folder.name)/"saeed-en-test.pdf")
source='عندك فكرة مشروع؟ خلينا نرتبها سوا، من التخطيط إلى تحديد الأسعار.\nالفاتورة رقم 2027-15، بمبلغ 1,250.50 SAR.\n'
long='\n\n'.join(f'{i+1}. '+source+'هذا نموذج اختبار لتوزيع النص العربي على عدة صفحات من دون حذف للمحتوى.' for i in range(45))
translation='Got a project idea? Let’s organize it together, from planning to setting your prices.\nInvoice 2027-15: 1,250.50 SAR.'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME_BIN') or shutil.which('google-chrome') or shutil.which('chromium'),headless=True,args=['--no-sandbox'])
 c=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1,service_workers='block')
 page=c.new_page(); errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
 fixture=json.dumps({'title':'اختبار تنسيق','source':long})
 page.add_init_script("localStorage.setItem('saeed-podcast-studio-v16',"+json.dumps(fixture)+")")
 page.goto(base)
 page.locator('nav [data-go="source"]').click()
 assert page.locator('#source-text').input_value()==long, errors
 assert page.locator('#print-source').is_enabled(), errors
 page.locator('#print-source').click()
 assert page.locator('#print-sheet').is_visible()
 assert page.locator('#print-text p').count()==45
 assert page.locator('#print-text p').first.get_attribute('dir')=='auto'
 assert page.locator('#print-sheet').evaluate('(s)=>s.scrollWidth<=s.clientWidth')
 page.evaluate('''() => { window.printCalls = 0; window.print = () => { window.printCalls += 1; }; }''')
 page.locator('#print-confirm').tap()
 page.wait_for_function('window.printCalls >= 1', timeout=5000)
 assert page.evaluate('window.printCalls')==1, errors
 assert page.locator('#print-sheet').is_visible(), 'preview must survive print return'
 page.pdf(path=ar_path,prefer_css_page_size=True,print_background=True)
 page.locator('#print-close').click()
 assert not page.locator('#print-sheet').is_visible()
 assert page.locator('.shell').evaluate('(s)=>!s.inert')
 assert page.locator('#source-text').input_value()==long
 assert not errors, errors
 # Separate fixture: a short, complete translation with the same paragraph structure
 # as its own source. The multipage stress-test text above is not its source.
 page.close()
 page=c.new_page()
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
 fixture=json.dumps({'title':'اختبار تنسيق','source':source,'translation':translation,'translationKind':'text','translationResultLang':'en','translationLang':'en','translationBase':source})
 page.add_init_script("localStorage.setItem('saeed-podcast-studio-v16',"+json.dumps(fixture)+")")
 page.add_init_script("localStorage.setItem('saeed-podcast-gemini-remember-v1',"+json.dumps(json.dumps({'key':'test-key-not-a-real-api-key','free':True,'privacy':True}))+")")
 page.goto(base)
 page.locator('nav [data-go="source"]').click()
 assert page.locator('#source-text').input_value()==source
 assert page.locator('#translation-text').input_value()==translation
 assert page.locator('#print-translation').is_disabled(), 'legacy translation must be reviewed'
 assert page.locator('#export-translation').is_disabled()
 assert page.locator('#review-translation').is_enabled()
 # Mock the independent review without sending any text or key to Google.
 reviews=[]
 def review_route(route):
  if route.request.method=='OPTIONS':
   route.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type,x-goog-api-key'});return
  reviews.append(route.request.post_data_json)
  result=json.dumps({'approved':True,'translation':translation,'reason':''})
  route.fulfill(json={'candidates':[{'finishReason':'STOP','content':{'parts':[{'text':result}]}}]},headers={'Access-Control-Allow-Origin':'*'})
 page.route('https://generativelanguage.googleapis.com/**',review_route)
 page.locator('#review-translation').click()
 page.wait_for_function("document.getElementById('cloud-work').hidden", timeout=10000)
 assert page.locator('#print-translation').is_enabled(), (page.locator('#translation-status').text_content(),len(reviews),errors)
 assert len(reviews)==1
 assert page.locator('#translation-text').input_value()==translation
 page.locator('#print-translation').click()
 assert page.locator('#print-text').get_attribute('lang')=='en'
 assert page.locator('#print-text').get_attribute('dir')=='ltr'
 page.pdf(path=en_path,prefer_css_page_size=True,print_background=True)
 page.locator('#print-close').click()
 assert page.locator('#source-text').input_value()==source
 assert page.locator('#translation-text').input_value()==translation
 page.locator('#translation-text').fill(translation+' edit')
 assert page.locator('#print-translation').is_disabled()
 assert page.locator('#export-translation').is_disabled()
 assert page.locator('#review-translation').is_enabled()
 page.locator('#source-text').fill(source+' change')
 assert page.locator('#review-translation').is_disabled()
 assert page.locator('#print-translation').is_disabled()
 assert not errors, errors
 b.close()
for file in [ar_path,en_path]:
 doc=fitz.open(file); print(file,'pages',len(doc),'size',doc[0].rect)
 assert abs(doc[0].rect.width-595)<2 and abs(doc[0].rect.height-842)<2
 for pg in doc:
  text=pg.get_text()
  assert len(text.strip())>10, 'blank page'
  assert 'طباعة / حفظ PDF' not in text
  blocks=pg.get_text('blocks')
  assert all(x0>=35 and x1<=pg.rect.width-35 and y0>=35 and y1<=pg.rect.height-35 for x0,y0,x1,y1,*_ in blocks), blocks
 if 'ar-test' in file:
  assert len(doc)>1
  assert doc[-1].get_text().strip()
 else:
  assert '1,250.50 SAR' in doc[0].get_text().replace('\n',' ')
  assert len(doc)==1
print('PASS: mobile 390px preview, retained after print, RTL multipage A4, LTR translation A4, preserved saved text, no live API')

server.shutdown()
folder.cleanup()

