# build.sh CRATE: builds a program into build/, with no proofs.
set -eu
. /repo/tools/rattle/compile.sh
crate=$1; t=$(mktemp -d)
make_below $crate
make $t/$crate $crate $(root_of $crate) $(faces $crate)
objects=""; for d in $(closure $crate); do objects="$objects $o/$d.rto"; done
link /build/$crate $crate "$(closure $crate) $crate" $objects $t/$crate.rto
