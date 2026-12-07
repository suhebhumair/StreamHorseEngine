import sqlite3
import os
import datetime

# Determine directories
base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
db_path = os.path.join(base_dir, 'backend', 'data', 'network.db')
backups_dir = os.path.join(base_dir, 'backups')
backend_backups_dir = os.path.join(base_dir, 'backend', 'backups')

os.makedirs(backups_dir, exist_ok=True)
os.makedirs(backend_backups_dir, exist_ok=True)

timestamp = datetime.datetime.now().strftime('%Y%m%d_%H%M%S')
backup_filename = f"pre_cohort_enrichment_{timestamp}.db"
backup_path = os.path.join(backups_dir, backup_filename)
backend_backup_path = os.path.join(backend_backups_dir, backup_filename)

print(f"Starting SQLite snapshot from {db_path} to {backup_path}...")

# 1. Connect and flush WAL
src_conn = sqlite3.connect(db_path)
src_conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")

# 2. Snapshot using SQLite .backup API
dst_conn = sqlite3.connect(backup_path)
src_conn.backup(dst_conn)
dst_conn.close()

# Also save copy in backend/backups for convenience
dst_conn2 = sqlite3.connect(backend_backup_path)
src_conn.backup(dst_conn2)
dst_conn2.close()

src_conn.close()

# 3. Verify backup integrity
chk_conn = sqlite3.connect(backup_path)
integrity = chk_conn.execute("PRAGMA integrity_check").fetchone()[0]
chk_conn.close()

print(f"Snapshot created successfully: {backup_path}")
print(f"File size: {os.path.getsize(backup_path)} bytes")
print(f"Integrity check: {integrity}")

if integrity != 'ok':
    raise RuntimeError("Backup failed integrity check!")
