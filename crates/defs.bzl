"""How this repository's crates are built."""

load("@rattle//bazel:rules.bzl", "rattle_library", "rattle_test")

def tested_library(name, test_modules, foreign = False, **kwargs):
    """A proved crate, and NAME.run_tests, which runs its tests.

    The tests aren't proved, only run: `test_modules` has their modules, and those with only what they use.
    `foreign` says that it or a crate below it calls C.
    """
    rattle_library(name = name, unproved_tests = test_modules, **kwargs)
    rattle_test(
        name = name + ".run_tests",
        const_eval = kwargs.get("const_eval", False),
        crate = ":" + name,
        proved = False,
        **({"cc_deps": []} if foreign else {})
    )
