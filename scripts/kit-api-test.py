"""Consent and source-only journey acceptance; fictional data on a loopback API only."""
import json, secrets, sys, urllib.request, urllib.error
from urllib.parse import urlparse
base=sys.argv[1]
assert urlparse(base).hostname in ('127.0.0.1','localhost')
token=None

def request(path, method='GET', body=None, expected=200):
    headers={'Content-Type':'application/json'}
    if token: headers['Authorization']='Bearer '+token
    req=urllib.request.Request(base+path,method=method,headers=headers,data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(req,timeout=30) as r: code,value=r.status,json.load(r)
    except urllib.error.HTTPError as e: code,value=e.code,json.load(e)
    assert code==expected,(path,code,value)
    return value

account={'authUsername':'kit_'+secrets.token_hex(6),'authPassword':'fictional-test-passphrase','authEmail':'fictional@example.invalid','authAIConsent':False}
request('/auth/register','POST',dict(account,authEmail='bad'),400)
request('/auth/register','POST',dict(account,authPassword='short'),400)
request('/auth/register','POST',dict(account,authPassword='長'*30),400)
auth=request('/auth/register','POST',account)
assert 'email' not in json.dumps(auth).lower()
token=auth['authToken']
assert request('/account-preferences')=={'readingAIConsent':False}
persona=request('/personas','POST',{'draftName':'Kit source reader','draftDescription':'Fictional farmer and poet','draftAttributes':[],'draftContext':'','draftAvatar':None,'draftRevision':None})
request(f"/personas/{persona['personaId']}/select",'POST')
state=request('/journey-session')
def command(action,text=None):
    global state
    state=request('/journey-session','POST',{'commandPersonaId':persona['personaId'],'expectedRevision':state['workflow']['workflowRevision'],'commandAction':action,'commandText':text})
    return state
command('question');command('draft','What can I learn from patience?');command('begin')
for n in range(6):
    revision=state['workflow']['workflowRevision']
    command('line')
    assert len(state['workflow']['workflowCasting']['completedLines'])==n+1
    request('/journey-session','POST',{'expectedRevision':revision,'commandAction':'line'},409)
    assert request('/journey-session')==state,'refresh preserves each line'
assert state['workflow']['workflowCasting']['result']
request('/journey-session','POST',{'expectedRevision':state['workflow']['workflowRevision'],'commandAction':'line'},409)
request('/private-casting/interpret','POST',state['workflow']['workflowCasting'],409)
command('result');event=state['workflow']['workflowEventId']
request(f'/game/contemplation/{event}','POST',{},409)
assert state['interpretation'] is None and state['aiConsent'] is False
command('interpretation');command('reflection');command('journal','My own source-text reflection.')
command('movement');revision=state['workflow']['workflowRevision'];destination=state['movement']['final']['stateId'];command('acknowledge')
request('/journey-session','POST',{'expectedRevision':revision,'commandAction':'acknowledge'},409)
assert state['game']['gameJourney']['journeyCurrentStateId']==destination
assert state['history'][0]['eventId']==event and state['history'][0]['completed']
command('question');command('draft','A newer unfinished question')
assert state['history'][0]['eventId']==event and state['history'][0]['journal']=='My own source-text reflection.'
request('/account-preferences','PUT',{'readingAIConsent':True})
assert request('/journey-session')['aiConsent'] is True
request('/account-preferences','PUT',{'readingAIConsent':False})
assert request('/journey-session')['aiConsent'] is False
legacy={'authUsername':'legacy_'+secrets.token_hex(6),'authPassword':'fictional-legacy-passphrase'}
token=request('/auth/register','POST',legacy)['authToken']
assert request('/account-preferences')=={'readingAIConsent':False}
token=request('/auth/login','POST',legacy)['authToken']
missing={'authUsername':'missing_'+secrets.token_hex(6),'authPassword':'fictional-password'}
for _ in range(10): request('/auth/login','POST',missing,401)
request('/auth/login','POST',missing,429)
print('PASS: backward-compatible registration, email privacy, password byte bound, persisted default-off consent, server-side journey/private model denial, six resumable lines, source-only reflection/movement, duplicate guards, completed history and throttling')
