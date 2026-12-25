package demo;

import com.google.common.base.Joiner;

final class Names {
    static String joined(String... names) {
        return Joiner.on(", ").join(names);
    }

    private Names() {}
}
