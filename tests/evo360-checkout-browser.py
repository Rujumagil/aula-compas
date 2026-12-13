import os,re,urllib.request,json,time
from playwright.sync_api import sync_playwright,expect
o=os.environ['QA_ORIGIN']; password=os.environ['QA_PASSWORD']; control=os.environ['QA_CONTROL']

def fixture_event(session,kind):
    data=json.dumps({'sessionId':session,'kind':kind}).encode()
    req=urllib.request.Request(o+'/qa/fixture-event',data=data,headers={'content-type':'application/json','x-qa-control':control},method='POST')
    with urllib.request.urlopen(req,timeout=10) as r:
        assert r.status==200
        return json.load(r)['code']

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('QA_CHROMIUM_BIN'),args=['--no-sandbox'])
    def new_page(w):
        ctx=b.new_context(viewport={'width':w,'height':844},service_workers='block')
        page=ctx.new_page()
        page.route('https://checkout.stripe.com/**',lambda r:r.fulfill(status=200,body='LOCAL SIMULATED STRIPE CHECKOUT, NO PAYMENT',content_type='text/plain'))
        return ctx,page
    def sign_in(page,email,signup=False):
        expect(page.locator('#email')).to_be_visible(timeout=16000)
        if signup:
            page.locator('[data-mode="signup"]').click()
            page.locator('[name="fullName"]').fill('Alumno Organiza QA')
            page.locator('[name="confirmPassword"]').fill(password)
            page.locator('#auth-form input[type=checkbox]').check()
        page.locator('#email').fill(email)
        page.locator('#password').fill(password)
        page.locator('#auth-form button[type=submit]').click()
        expect(page.locator('[data-evo-checkout]')).to_be_visible(timeout=20000)
        if page.locator('[data-push-dismiss]').is_visible(): page.locator('[data-push-dismiss]').click()
    def checkout(pck,email,width,signup=False):
        ctx,page=new_page(width)
        page.goto(o+'/#catalog/paquetes')
        card=page.locator('[data-price-plan="'+pck+'"]')
        expect(card.get_by_role('link',name='Inscripción de prueba')).to_be_visible(timeout=16000)
        card.get_by_role('link',name='Inscripción de prueba').click()
        sign_in(page,email,signup)
        if pck=='implementa':
            expect(page.get_by_text('En EVO Implementa Stripe puede ofrecer 3 meses sin intereses',exact=False)).to_be_visible()
        status=page.locator('[data-evo-checkout-status]')
        expect(status).to_have_text('Sin compra de prueba',timeout=10000)
        btn=page.get_by_role('button',name='Continuar a Stripe de prueba')
        expect(btn).to_be_disabled()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('[name=consent]').check()
        expect(btn).to_be_enabled()
        btn.click()
        page.wait_for_url('https://checkout.stripe.com/c/pay/cs_test_*',timeout=12000)
        session=re.search(r'(cs_test_[A-Za-z0-9]+)',page.url).group(1)
        page.goto(o+'/?evo360Checkout=return')
        expect(page.get_by_text('Pago aún no confirmado',exact=True)).to_be_visible(timeout=15000)
        page.goto(o+'/#checkout/'+pck)
        expect(status).to_have_text('Pago aún no confirmado',timeout=10000)
        # A refresh/cancel without payment must not create a new order or grant access.
        page.locator('[name=consent]').check()
        btn.click();page.wait_for_url('https://checkout.stripe.com/c/pay/cs_test_*',timeout=12000)
        assert session in page.url
        page.goto(o+'/#checkout/'+pck)
        expect(status).to_have_text('Pago aún no confirmado',timeout=12000)
        assert fixture_event(session,'payment')=='proof_recorded'
        page.get_by_role('button',name='Actualizar estado').click()
        expect(status).to_have_text('Pago de prueba confirmado · formación disponible',timeout=10000)
        page.get_by_role('link',name='Ir a Mis cursos').click()
        expect(page.get_by_role('heading',name='Mis cursos',exact=True)).to_be_visible(timeout=15000)
        count=page.evaluate('campusCourses().length')
        assert count=={'organiza':1,'implementa':5,'dirige':11}[pck],(pck,count)
        print('PASS '+pck+' public catalog → '+('signup' if signup else 'login')+' → consent → idempotent checkout → pending return → signed synthetic notification → '+str(count)+' courses')
        return ctx,page,session
    ctx,page,session=checkout('organiza','qa-organiza@example.invalid',320,True)
    time.sleep(1.2)
    assert fixture_event(session,'refund')=='revoked'
    page.evaluate("location.hash='#checkout/organiza'")
    expect(page.locator('[data-evo-checkout-status]')).to_have_text('Compra de prueba reembolsada',timeout=12000)
    expect(page.get_by_role('link',name='Ir a Mis cursos')).to_be_hidden()
    page.evaluate("location.hash='#courses'")
    expect(page.get_by_text('Todavía no tienes una especialidad',exact=False)).to_be_visible(timeout=12000)
    assert page.evaluate('campusCourses().length')==0
    page.evaluate("location.hash='#checkout/organiza'")
    page.reload()
    expect(page.locator('[data-evo-checkout-status]')).to_have_text('Compra de prueba reembolsada',timeout=15000)
    print('PASS actual authenticated refund projection remains revoked after reload')
    ctx.close()
    ctx,page,_=checkout('implementa',os.environ['QA_EMAIL'],390)
    ctx.close()
    ctx,page,_=checkout('dirige',os.environ['QA_OTHER'],1440)
    ctx.close()
    ctx,page=new_page(390)
    page.goto(o+'/#checkout/implementa')
    sign_in(page,'ajeno@example.invalid')
    expect(page.locator('[data-evo-checkout-status]')).to_have_text('Sin compra de prueba',timeout=10000)
    assert page.evaluate('campusCourses().length')==0
    print('PASS second account sees no purchase or courses from other students')
    ctx.close();b.close()
