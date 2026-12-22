use std::collections::BTreeMap;

fn main() {
    let mut counts: BTreeMap<String, u32> = BTreeMap::new();
    for word in "a b a".split(' ') {
        *counts.entry(word.to_string()).or_insert(0) += 1;
    }
    println!("{:?}", counts);
}
