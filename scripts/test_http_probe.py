import urllib.request
import urllib.parse
import ssl
import json
import re

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
}

def probe_url(url):
    print(f"Testing URL: {url}")
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10, context=ctx) as response:
            status = response.status
            content = response.read(50000).decode('utf-8', errors='ignore')
            print(f"  Status: {status}, Length: {len(content)}")
            return status, content
    except Exception as e:
        print(f"  Error: {e}")
        return None, None

# Test YouTube channel
probe_url("https://www.youtube.com/@StreamHorse/about")
# Test a website
probe_url("https://www.chronofhorse.com")
