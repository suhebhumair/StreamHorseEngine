import urllib.request
import ssl
import re

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
}

url = "https://www.youtube.com/@streamhorsetv"
req = urllib.request.Request(url, headers=headers)
try:
    with urllib.request.urlopen(req, timeout=10, context=ctx) as response:
        content = response.read(200000).decode('utf-8', errors='ignore')
        print("Status:", response.status)
        sub_match = re.search(r'([\d.,]+[kmb]?\s*subscribers?)', content, re.I)
        print("Sub match:", sub_match.group(0) if sub_match else "None")
        links = re.findall(r'href=["\'](https?://(?:www\.)?(?:instagram|tiktok|facebook|twitter|x)\.com/[^"\']+)["\']', content, re.I)
        print("Social links found:", links)
except Exception as e:
    print("Error:", e)
