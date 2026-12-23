#!/bin/bash
# prove.sh CRATE [theorem options, such as --only PREFIX]: a trial of the crate's proofs, with those below it as contracts.
set -eu
crate=$1; shift
st=/state; mkdir -p $st
cd /kit/runfiles/_main
rattle=../rattle+/rattle
line=$(grep -F ' theorem --threads' /kit/pattern.dev)
# The logic's options and the library's, as Bazel gave them.
eval "all=(${line#*--output \"\$state/theorem\"})"
logic=(); contracts=(); records=()
for ((i = 0; i < ${#all[@]}; i++)); do
  case ${all[i]} in
    --logic | --logic-hashes | --checked-logic | --max*) logic+=("${all[i]}" "${all[i+1]}") ;;
    --contracts) contracts+=("${all[i]}" "${all[i+1]}") ;;
    --records) records+=("${all[i]}" "${all[i+1]}") ;;
  esac
done
below() { awk -v c=$1 '$1==c{for(i=3;i<=NF;i++)print $i}' /repo/crates/crates.txt; }
closure() { local d; for d in $(below $1); do closure $d; echo $d; done | awk '!s[$0]++'; }
antt() { local f; [ ! -d /repo/crates/$1/$2 ] || (cd /repo/crates/$1/$2 && find . -name '*.antt' | sed 's|^\./||' | sort | while read -r f; do echo $3; echo $f=/repo/crates/$1/$2/$f; done); }
direct() { local d; for d in $(below $1); do echo --interface $st/$d.rti --codegen-interface $st/$d.rtc --contracts $st/$d.contracts; done; }
# With the layouts, constants can call the crates below.
layouts=(); for c in core std; do layouts+=(--interface /bundle/library/$c/$c.rti --codegen-interface /bundle/library/$c/$c.rtc); done
for d in $(closure $crate); do
  # Only a crate that changed is checked again.
  key=$(cd /repo/crates/$d && find src specs lemmas -type f 2> /dev/null | sort | xargs cat | sha256sum; for e in $(below $d); do cat $st/$e.key; done)
  [ "$key" != "$(cat $st/$d.key 2> /dev/null)" ] || continue
  own=($(direct $d)); below_layouts=()
  for e in $(below $d); do below_layouts+=(--interface $st/$e.rti --codegen-interface $st/$e.rtc); done
  $rattle interface --crate-name $d --output $st/$d.rti --codegen-output $st/$d.rtc "${layouts[@]}" "${below_layouts[@]}" /repo/crates/$d/src/lib.rt
  $rattle contracts --threads 8 --crate-name $d --output $st/$d.contracts "${logic[@]}" "${layouts[@]}" "${contracts[@]}" "${own[@]}" $(antt $d specs --antt) --untracked /repo/crates/$d/src/lib.rt
  echo "$key" > $st/$d.key
done
for d in $(closure $crate); do records+=(--records $st/$d.contracts.records); done
rm -f $st/$crate.theorem
root=/repo/crates/$crate/src/lib.rt; [ -f $root ] || root=/repo/crates/$crate/src/main.rt
$rattle theorem --threads 8 "$@" --untracked --trial --crate-name $crate --output $st/$crate.theorem "${logic[@]}" "${layouts[@]}" "${contracts[@]}" "${records[@]}" $(direct $crate) $(antt $crate proofs --antt) $(antt $crate specs --spec) $root && echo "$crate passes its trial"
