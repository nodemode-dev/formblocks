#ifndef FORMBLOCKS_PYTHON_HOST_H
#define FORMBLOCKS_PYTHON_HOST_H

/* The whole of Python that Swift sees. Every text is UTF-8. A returned text or error belongs to the caller, who gives
 * it back to fb_python_free. */

int fb_python_start(const char *_Nonnull bundle, char *_Nullable *_Nonnull error);

char *_Nullable fb_python_call(const char *_Nonnull function, const char *_Nullable first, const char *_Nullable second,
                               const char *_Nullable third, char *_Nullable *_Nonnull error);

void fb_python_free(char *_Nullable text);

#endif
