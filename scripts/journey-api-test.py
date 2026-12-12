"""Opt-in acceptance against a disposable local database/API (no AI calls).

Run with: python3 scripts/journey-api-test.py http://127.0.0.1:8080
Creates one uniquely named test account; use only a disposable database.
"""
import json
import os
import subprocess
from urllib.parse import urlparse
import secrets
import sys
import urllib.error
import urllib.request

base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8080'
token = None


def request(path, body=None, expected=200):
    headers = {'Content-Type': 'application/json'}
    if os.environ.get('LEELA_PREVIEW_TEST_COOKIE'):
        headers['Cookie'] = os.environ['LEELA_PREVIEW_TEST_COOKIE']
    if token:
        headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(base + path, data=json.dumps(body).encode() if body is not None else None, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            assert response.status == expected, response.status
            return json.load(response)
    except urllib.error.HTTPError as error:
        assert error.code == expected, (error.code, error.read().decode())
        return json.load(error)


auth = request('/auth/register', {'authUsername': 'journey_test_' + secrets.token_hex(5), 'authPassword': secrets.token_urlsafe(24), 'authAIConsent': True})
token = auth['authToken']
persona = request('/personas', {'draftName': 'Journey acceptance', 'draftDescription': 'A fictional test traveller', 'draftAttributes': [], 'draftContext': 'Disposable integration test', 'draftAvatar': None, 'draftRevision': None})
request(f"/personas/{persona['personaId']}/select", {})
state = request('/journey-session')


def command(action, text=None, visual=None):
    global state
    state = request('/journey-session', {'expectedRevision': state['workflow']['workflowRevision'], 'commandAction': action, 'commandText': text, 'commandVisual': visual})
    return state


command('question')
command('draft', 'What does persistence preserve?')
assert request('/journey-session')['workflow']['workflowQuestion'] == 'What does persistence preserve?'
command('begin')
origin = state['game']['gameJourney']['journeyCurrentStateId']
old_revision = state['workflow']['workflowRevision']
command('line')
request('/journey-session', {'expectedRevision': old_revision, 'commandAction': 'next', 'commandText': None, 'commandVisual': None}, 409)
assert request('/journey-session')['workflow']['workflowCasting'] == state['workflow']['workflowCasting']
request('/game/casting/new', {}, 409)
for _ in range(150):
    if state['workflow']['workflowCasting']['result']:
        break
    command('line')
else:
    raise AssertionError('Casting did not finish')
command('result')
assert len(state['history']) == 1
assert state['history'][0]['rawCasting']['completedLines'] == state['workflow']['workflowCasting']['completedLines']
assert state['game']['gameJourney']['journeyCurrentStateId'] == origin
command('interpretation')
# Preserve the live reading gate. A fixture may be inserted only into an
# explicitly supplied loopback test database; it never enters application code.
request('/journey-session', {'expectedRevision': state['workflow']['workflowRevision'], 'commandAction': 'reflection'}, 409)
fixture_db = os.environ.get('TAO_JOURNEY_TEST_DB')
if not fixture_db:
    print('PASS: persisted casting, stale revision, deferred movement and reading gate. SKIP reflection/movement: set TAO_JOURNEY_TEST_DB to a disposable loopback test database.')
    sys.exit(0)
parsed = urlparse(fixture_db)
assert parsed.hostname in ('localhost', '127.0.0.1') and parsed.path == '/leela_preview', 'Reading fixtures require the isolated local leela_preview database'
event_id = state['workflow']['workflowEventId']
assert isinstance(event_id, int)
fixture = {'context': 'TEST FIXTURE: recorded encounter.', 'primary_hexagram': 'TEST FIXTURE: primary.', 'changing_lines': ['TEST FIXTURE: changes.'], 'transformation': 'TEST FIXTURE: resulting.', 'possible_readings': ['TEST FIXTURE'], 'questions_for_contemplation': ['TEST FIXTURE']}
body = json.dumps(fixture).replace("'", "''")
subprocess.run(['psql', fixture_db, '-v', 'ON_ERROR_STOP=1', '-q'], input=f"INSERT INTO contemplations (game_event_id,response) VALUES ({event_id},'{body}'::jsonb);", text=True, check=True)
command('reflection')
command('journal', 'A durable reflection.\nWith a second line.')
assert request('/journey-session')['workflow']['workflowJournal'] == 'A durable reflection.\nWith a second line.'
command('movement', 'A durable reflection.\nWith a second line.')
target = state['movement']['final']['stateId']
ack_revision = state['workflow']['workflowRevision']
command('acknowledge')
request('/journey-session', {'expectedRevision': ack_revision, 'commandAction': 'acknowledge'}, 409)
assert state['game']['gameJourney']['journeyCurrentStateId'] == target
assert state['game']['gameJourney']['journeyPreviousStateId'] == origin
assert state['workflow']['workflowStage'] == 'progress'
assert len(state['history']) == 1
command('question')
assert state['workflow']['workflowQuestion'] == ''
print('PASS: authentication, question recovery, stale Next, prototype lock, six lines, raw history, journal recovery, deferred movement, next cycle')
