# test.sh CRATE: runs a crate's tests, each in its own process.
set -eu
. /repo/tools/rattle/compile.sh
crate=$1; t=$(mktemp -d); root=$(root_of $crate)
make_below $crate
make $t/$crate $crate $root --tests $(faces $crate)
$b/rattle test-list --crate-name $crate --output $t/list --tests $layouts $(faces $crate) $root
make $t/harness harness /harness/plain.rt --interface $t/$crate.rti --codegen-interface $t/$crate.rtc
objects=""; for d in $(closure $crate); do objects="$objects $o/$d.rto"; done
link $t/run harness "$(closure $crate) $crate" $objects $t/$crate.rto $t/harness.rto
bash /run_tests.sh $t/run $t/run $t/list
