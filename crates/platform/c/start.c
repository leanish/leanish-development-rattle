/* What Rattle's library can't do: starting a program, and learning how it ended.
 * Texts end in a NUL, and files are descriptors. */

#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <pthread.h>
#include <signal.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <unistd.h>

/* Every function here is safe whatever it's given, since Rattle's callers have nothing to prove. */

/* What the new process does until it's the program. It may only call what's safe after a fork with other threads. */
static void become(const char *path, const char *directory, char **arguments, char **variables, const int files[3], int alone) {
    if (alone && setsid() < 0) return;
    for (int i = 0; i < 3; i++) {
        if (dup2(files[i], i) < 0) return;
    }
    if (*directory && chdir(directory) != 0) return;
    /* Rattle's runtime ignores SIGPIPE, which the program would inherit. */
    for (int number = 1; number < NSIG; number++) signal(number, SIG_DFL);
    sigset_t none;
    sigemptyset(&none);
    sigprocmask(SIG_SETMASK, &none, NULL);
    execve(path, arguments, variables);
}

/* Starts a program and puts its number in `pid`. Gives 0, or the error. `request` holds the program's file, the
 * folder to run in (empty for this one), its arguments from its own name on, and its variables as NAME=VALUE.
 * With `alone`, it leads a process group of its own, which has the program's number.
 *
 * It isn't posix_spawn, which finds out about an error through memory that both processes share. Docker's x86-64
 * emulation on a Mac doesn't share it, and every program would seem to start. */
int leanish_start(const uint8_t *request, size_t length, size_t arguments, int input, int output, int errors, int alone, int *pid) {
    const char *path = (const char *)request;
    size_t texts = 0;
    for (size_t i = 0; i < length; i++) texts += request[i] == 0;
    if (texts < 2 || request[length - 1] != 0 || arguments > texts - 2) return EINVAL;

    /* Closed without a word when the program starts. */
    int problem[2];
    if (pipe2(problem, O_CLOEXEC) != 0) return errno;

    /* The arguments and the variables, each list with a NULL at its end. */
    char **lists = calloc(texts, sizeof(char *));
    if (!lists) {
        close(problem[0]);
        close(problem[1]);
        return ENOMEM;
    }
    const char *directory = path + strlen(path) + 1;
    const char *text = directory + strlen(directory) + 1;
    for (size_t i = 0; i < texts - 2; i++) {
        lists[i < arguments ? i : i + 1] = (char *)text;
        text += strlen(text) + 1;
    }

    const int files[3] = {input, output, errors};
    pid_t started = fork();
    if (started == 0) {
        become(path, directory, lists, lists + arguments + 1, files, alone);
        int error = errno;
        _exit(write(problem[1], &error, sizeof error) == sizeof error ? 127 : 126);
    }
    int error = started < 0 ? errno : 0;
    close(problem[1]);
    free(lists);
    if (started > 0) {
        ssize_t count;
        do count = read(problem[0], &error, sizeof error);
        while (count < 0 && errno == EINTR);
        if (count > 0) waitpid(started, NULL, 0);
        else error = 0;
        *pid = started;
    }
    close(problem[0]);
    return error;
}

/* Whether this user can run the file at `path`. */
int leanish_can_run(const uint8_t *path, size_t length) {
    return length > 0 && path[length - 1] == 0 && access((const char *)path, X_OK) == 0;
}

/* A file that can be read once the program ends, or -1. No program that starts later inherits it. */
int leanish_watch(int pid) {
    return (int)syscall(SYS_pidfd_open, pid, 0);
}

/* Waits until some file is ready, or for `milliseconds`; for as long as it takes if that's negative. Files that are
 * negative are left out. Bit 0 stands for `input` taking more, and bits 1 to 3 for `output`, `errors` and `ended`. */
int leanish_ready(int input, int output, int errors, int ended, int milliseconds) {
    struct pollfd files[] = {{input, POLLOUT, 0}, {output, POLLIN, 0}, {errors, POLLIN, 0}, {ended, POLLIN, 0}};
    int ready = 0;
    if (poll(files, 4, milliseconds) > 0) {
        for (int i = 0; i < 4; i++) {
            if (files[i].revents) ready |= 1 << i;
        }
    }
    return ready;
}

/* Waits for the program to end. Gives its exit code, or -1 if a signal ended it. */
int leanish_wait(int pid) {
    int status = 0;
    while (waitpid(pid, &status, 0) < 0) {
        if (errno != EINTR) return -1;
    }
    return WIFEXITED(status) ? WEXITSTATUS(status) : -1;
}

/* Kills a program that nobody has waited for yet, so its number is still its own. */
void leanish_kill(int pid) {
    kill(pid, SIGKILL);
}

/* Kills the process group `group`, or with `only_ask` leaves it alone. Gives whether it had anyone left in it. */
int leanish_kill_group(int group, int only_ask) {
    /* 0 and 1 would stand for this program's group and for every process. */
    return group > 1 && kill(-group, only_ask ? 0 : SIGKILL) == 0;
}

static const int endings[] = {SIGINT, SIGTERM, SIGHUP};

static sigset_t all_endings(void) {
    sigset_t set;
    sigemptyset(&set);
    for (size_t i = 0; i < sizeof endings / sizeof *endings; i++) sigaddset(&set, endings[i]);
    return set;
}

/* Keeps the signals that ask this program to end for `leanish_next_ending`. Threads started later do the same. */
void leanish_hold_endings(void) {
    sigset_t set = all_endings();
    pthread_sigmask(SIG_BLOCK, &set, NULL);
}

/* Waits for one of those signals and gives its number. */
int leanish_next_ending(void) {
    sigset_t set = all_endings();
    int number = 0;
    while (sigwait(&set, &number) != 0) {}
    return number;
}

/* Ends this program by that signal, or with the code a shell gives for it where a signal can't (a container's first
 * process ignores it). */
void leanish_end_by(int number) {
    signal(number, SIG_DFL);
    sigset_t set = all_endings();
    pthread_sigmask(SIG_UNBLOCK, &set, NULL);
    kill(getpid(), number);
    _exit(128 + number);
}
