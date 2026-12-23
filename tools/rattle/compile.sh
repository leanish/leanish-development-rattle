# Sourced by test.sh and build.sh: compiles crates without their proofs, and links them.
b=/bundle; lib="core os access heap global alloc std"; o=/state/objects; mkdir -p $o
layouts=""; for c in core std; do layouts="$layouts --interface $b/library/$c/$c.rti --codegen-interface $b/library/$c/$c.rtc"; done

quietly() { { "$@" 2>&1 1>&3 | { grep -v 'no theorem covers' || true; } >&2; } 3>&1; return "${PIPESTATUS[0]}"; }
root_of() { local lib=/repo/crates/$1/src/lib.rt; if [ -f $lib ]; then echo $lib; else echo /repo/crates/$1/src/main.rt; fi; }
below() { awk -v c=$1 '$1==c{for(i=3;i<=NF;i++)print $i}' /repo/crates/crates.txt; }
closure() { local d; for d in $(below $1); do closure $d; echo $d; done | awk '!s[$0]++'; }
faces() { local d; for d in $(below $1); do echo --interface $o/$d.rti --codegen-interface $o/$d.rtc; done; }

make() { # OUTPUT CRATE ROOT OPTIONS..: the crate's interface and object
  local output=$1 crate=$2 root=$3; shift 3
  $b/rattle interface --crate-name $crate --output $output.rti --codegen-output $output.rtc $layouts "$@" $root
  quietly $b/rattle object --crate-name $crate --output $output.rto --baseline $layouts "$@" $root
}

make_below() { # CRATE: all that it uses. Only a crate that changed is compiled again.
  local d e key
  for d in $(closure $1); do
    key=$(cd /repo/crates/$d && find src -type f | sort | xargs cat | sha256sum; for e in $(below $d); do cat $o/$e.key; done)
    [ "$key" != "$(cat $o/$d.key 2> /dev/null)" ] || continue
    rm -f $o/$d.key
    make $o/$d $d /repo/crates/$d/src/lib.rt $(faces $d)
    echo "$key" > $o/$d.key
  done
}

link() { # OUTPUT NAME CRATES OBJECTS..: a program from the objects and the library, with the crates' C functions
  local output=$1 name=$2 crates=$3 objects="" sources="" image="" c work; shift 3
  work=$(mktemp -d)
  for c in $lib; do objects="$objects $b/library/$c/$c.rto"; done
  objects="$objects $*"
  for c in $crates; do sources="$sources $(ls /repo/crates/$c/c/*.c 2> /dev/null || true)"; done
  if [ -n "${sources// /}" ]; then
    $b/rattle imports --crate-name $name --output $work/imports.o $objects
    gcc -O2 -Wall -Wextra -Werror -o $work/image $work/imports.o $sources
    image="--image $work/image"
  fi
  quietly $b/rattle link --unproved --crate-name $name --output $output $image $objects
}
