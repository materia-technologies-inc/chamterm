#ifndef CPTY_H
#define CPTY_H

#include <sys/types.h>

/// Starts `path` with `argv` and `envp` in `cwd`, in a new PTY of `rows` x `cols`. Returns the child's process id and
/// sets `*master` to the PTY's controlling end, or returns -1 with errno set.
pid_t cpty_spawn(const char *path, char *const argv[], char *const envp[], const char *cwd, unsigned short rows,
                 unsigned short cols, int *master);

/// Tells the PTY, and so the program in it, its new size.
int cpty_resize(int master, unsigned short rows, unsigned short cols);

#endif
