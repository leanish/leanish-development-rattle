# test.sh CRATE: runs a crate's tests, each in its own process.
set -e
b=/bundle; lib="core os access heap global alloc std"; o=/tmp/o; mkdir -p $o
below() { awk -v c=$1 '$1==c{for(i=3;i<=NF;i++)print $i}' /repo/crates/crates.txt; }
step() { $b/rattle "$1" --crate-name "$2" --output "$o/$2.$3" "${@:4}"; }
libfaces=""; for c in core std; do libfaces="$libfaces --interface $b/library/$c/$c.rti --codegen-interface $b/library/$c/$c.rtc"; done
faces() { for d in $(below $1); do echo --interface $o/$d.rti --codegen-interface $o/$d.rtc; done; }
make() { # CRATE ROOT [--tests]
  local f="$libfaces $(faces $1) $4"
  step interface $1 rti $3 $f --codegen-output $o/$1.rtc $2
  step object $1 rto $3 --baseline $f $2 2>&1 | { grep -v 'no theorem covers' || true; }
}
done_=""
need() { local d; for d in $(below $1); do need $d; done; case "$done_ " in *" $1 "*) return;; esac; done_="$done_ $1"
  make $1 /repo/crates/$1/src/lib.rt "$([ $1 = $target ] && echo --tests)"; }
target=$1; need $1
step test-list $1 list --tests $libfaces $(faces $1) /repo/crates/$1/src/lib.rt
make harness /harness/plain.rt "" "--interface $o/$1.rti --codegen-interface $o/$1.rtc"
objects=""; for c in $lib; do objects="$objects $b/library/$c/$c.rto"; done
for c in $done_ harness; do objects="$objects $o/$c.rto"; done
image=""
sources=$(for c in $done_; do ls /repo/crates/$c/c/*.c 2> /dev/null || true; done)
if [ -n "$sources" ]; then
  $b/rattle imports --crate-name harness --output $o/imports.o $objects
  gcc -O2 -Wall -Wextra -Werror -o $o/image $o/imports.o $sources
  image="--image $o/image"
fi
$b/rattle link --unproved --crate-name harness --output $o/harness $image $objects 2>&1 | { grep -v 'no theorem covers' || true; }
set +e
bash /run_tests.sh $o/harness $o/harness $o/$1.list
