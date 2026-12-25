# Where a program that Rattle compiled runs on a Mac. It holds nothing but the C library: every command runs outside.
FROM ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09
# A Mac's links, so that a path means the same on both sides.
RUN rm -rf /tmp /var && ln -s private/tmp /tmp && ln -s private/var /var && mkdir -p /private/tmp /private/var
