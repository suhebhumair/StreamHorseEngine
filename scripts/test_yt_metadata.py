import json
import re

with open('scripts/test_yt_initial_data.py', 'r') as f:
    pass

import urllib.request, ssl
ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE
headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'}
req = urllib.request.Request("https://www.youtube.com/@streamhorsetv", headers=headers)
with urllib.request.urlopen(req, timeout=10, context=ctx) as resp:
    html = resp.read().decode('utf-8', errors='ignore')

m = re.search(r'var ytInitialData\s*=\s*({.+?});</script>', html)
if m:
    data = json.loads(m.group(1))
    vm = data.get('header', {}).get('pageHeaderRenderer', {}).get('content', {}).get('pageHeaderViewModel', {})
    print("pageHeaderViewModel keys:", list(vm.keys()))
    print("metadata:", vm.get('metadata'))
    print("description:", vm.get('description'))
    
    # Check links
    links_vm = vm.get('attribution', {})
    print("attribution:", links_vm)

    # microformat
    mf = data.get('microformat', {}).get('microformatDataRenderer', {})
    print("microformat title:", mf.get('title'))
    print("microformat description:", mf.get('description')[:150] if mf.get('description') else None)
    print("microformat tags:", mf.get('tags'))
    print("microformat link:", mf.get('linkAlternates'))
    print("channelId:", data.get('metadata', {}).get('channelMetadataRenderer', {}).get('externalId'))
    print("channelUrl:", data.get('metadata', {}).get('channelMetadataRenderer', {}).get('channelUrl'))
