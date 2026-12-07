import sqlite3
import json

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()
rows = c.execute("""
    SELECT id, name, brand_survey, brand_survey_json 
    FROM entities 
    WHERE brand_survey_json IS NOT NULL AND TRIM(brand_survey_json) != '' AND brand_survey_json != '{}'
    LIMIT 3
""").fetchall()

for r in rows:
    print('ID:', r[0], 'Name:', r[1])
    try:
        data = json.loads(r[3])
        print('Keys:', list(data.keys()) if isinstance(data, dict) else len(data))
        print('Sample:', str(data)[:200])
    except Exception as e:
        print('JSON err:', e)
conn.close()
