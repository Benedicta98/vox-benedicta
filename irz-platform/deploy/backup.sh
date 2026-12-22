#!/bin/sh
# backup.sh daily | once — writes backups/irz-<time>.dump and .files.tar.gz, removes copies older than KEEP_DAYS.
set -eu
umask 077
once() {
  name="/backups/irz-$(date -u +%Y%m%d-%H%M%S)"
  pg_dump -Fc --no-owner -f "$name.dump.part"
  # Files never change once written, so copying them after the database keeps the pair whole.
  tar -czf "$name.files.tar.gz.part" -C /data .
  mv "$name.files.tar.gz.part" "$name.files.tar.gz"
  mv "$name.dump.part" "$name.dump"
  find /backups -maxdepth 1 -name 'irz-*' -mtime "+${KEEP_DAYS:-14}" -delete
  echo "saved $name"
}
case "${1:-daily}" in
  once) once ;;
  daily)
    trap 'exit 0' TERM INT
    while true; do
      # Three o'clock at night (UTC): the seconds left until then.
      now=$(date -u +%s); wait=$(( (86400 + 10800 - now % 86400) % 86400 )); [ "$wait" -gt 0 ] || wait=86400
      sleep "$wait" & wait $!
      once || echo "BACKUP FAILED" >&2
    done ;;
esac
