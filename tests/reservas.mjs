import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const b=await chromium.launch({channel:'chrome'})
const modes=['first','followup'].flatMap((type,i)=>['online','in_person'].map((id,k)=>({type,id,price:300-100*i+50*k})))
try{
for(const [i,m] of modes.entries()){
 const page=await b.newPage({viewport:{width:[320,390,430,1280][i],height:i===0?640:760}})
 page.setDefaultTimeout(6000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const origin='https://drabiancabarros.pages.dev'
 let request,approved=true,method
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),path=u.pathname
  if(u.origin===origin){
   if(!['/agendar/','/agendar/style.css','/agendar/app.js','/preview-hd.png'].includes(path))return r.abort()
   return r.fulfill({path:'public'+path+(path.endsWith('/')?'index.html':'')})
  }
  if(u.origin!=='https://agenda.libriconvites.com.br'||!path.startsWith('/api/public-booking/'))return r.abort()
  const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
  if(r.request().method()==='OPTIONS')return r.fulfill({headers,status:204})
  if(path.endsWith('/config'))return r.fulfill({headers,json:{modes}})
  if(path.endsWith('/slots'))return r.fulfill({headers,json:{slots:[{date:'2030-12-20',start_time:'10:00'}]}})
  if(path.endsWith('/status')||path.endsWith('/payment')){if(path.endsWith('/payment'))method=r.request().postDataJSON().payment_method;return r.fulfill({headers,json:{status:'reserved',expires_at:Date.now()/1000+7200,payment_ready:approved,payment_method:method,...(approved&&method==='pix'?{pix:'TEST-PIX',pix_key:'teste@example.com',pix_holder:'Teste',price:m.price}:{})}})}
  request=r.request().postDataJSON();method=request.payment_method
  return r.fulfill({headers,status:201,json:{appointment_type:m.type,modality:m.id,price:m.price,date:'2030-12-20',start_time:'10:00',payment_method:request.payment_method,code:'BBTEST',token:'test-token',expires_at:Date.now()/1000+7200}})
 })
 await page.goto(origin+'/agendar/')
 await page.fill('#cpf','52998224725');await page.click('#next')
 await page.locator('#types button').nth(Math.floor(i/2)).click();assert.equal(await page.locator('[data-step]:visible').count(),1);await page.locator('#modes button').nth(i%2).click();await page.locator('#dates button').first().click();await page.click('.slot');assert.equal(await page.locator('[data-step]:visible').count(),1)
 if(i<3){const pos=await page.locator('#reserve').boundingBox();assert.ok(pos&&pos.y+pos.height<=page.viewportSize().height,'CTA must be visible without scrolling');assert.ok(pos.height>=44);assert.equal(await page.evaluate(()=>document.body.classList.contains('compact-review')),true)}
 if(i%2)await page.check('[value=card]')
 await page.click('#reserve');await page.waitForSelector('#contact');assert.equal(await page.evaluate(()=>document.body.classList.contains('compact-review')),false)
 assert.equal(request.appointment_type,m.type);assert.equal(request.modality,m.id);assert.equal(request.expected_price,m.price)
 assert.equal(request.payment_method,i%2?'card':'pix')
 assert.ok(!(await page.getAttribute('#contact','href')).includes('52998224725'))
 if(i%2===0){await page.locator('#copy-pix').waitFor();assert.ok(await page.locator('#copy-key').isVisible())}else{await page.getByText('Solicite seu link de pagamento',{exact:false}).waitFor();assert.equal(await page.locator('#copy-key').isVisible(),false)}
 if(i===0){await page.click('#switch-payment');await page.click('#choose-card');await page.getByText('Solicite seu link de pagamento',{exact:false}).waitFor();assert.equal(await page.locator('#copy-pix').isVisible(),false);assert.match(decodeURIComponent(await page.getAttribute('#contact','href')),/Cartão de crédito/);await page.click('#switch-payment');await page.click('#choose-pix');await page.locator('#copy-pix').waitFor();assert.match(decodeURIComponent(await page.getAttribute('#contact','href')),/Pagamento: Pix/)}
 assert.deepEqual(errors,[]);await page.close()
}
}finally{await b.close()}
