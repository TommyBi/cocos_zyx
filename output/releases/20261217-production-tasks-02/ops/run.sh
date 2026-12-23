set -euo pipefail
umask 077
test ! -e switch.exit
rc=0;bash ops/switch.sh >switch.log 2>&1 || rc=$?
echo "$rc" > switch.exit
test "$rc" = 0 || exit "$rc"
rc=0;bash ops/post-verify.sh >post-verify.log 2>&1 || rc=$?
echo "$rc" >post-verify.exit
exit "$rc"
