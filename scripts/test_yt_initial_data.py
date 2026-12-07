import urllib.request
import ssl
import re
import json

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9',
}

url = "https://www.youtube.com/@streamhorsetv"
req = urllib.request.Request(url, headers=headers)
with urllib.request.urlopen(req, timeout=10, context=ctx) as response:
    html = response.read().decode('utf-8', errors='ignore')

# Extract ytInitialData
m = re.search(r'var ytInitialData\s*=\s*({.+?});</script>', html)
if m:
    data = json.loads(m.group(1))
    print("ytInitialData extracted! Keys:", list(data.keys()))
    header = data.get('header', {})
    print("Header keys:", list(header.keys()))
    # Check pageHeaderRenderer
    c4 = header.get('c4TabbedHeaderRenderer', {}) or header.get('pageHeaderRenderer', {})
    print("Header data preview:", str(c4)[:300])
else:
    print("ytInitialData not found with regex")
