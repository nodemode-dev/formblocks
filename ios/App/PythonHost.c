#include "PythonHost.h"

#if __has_include(<Python/Python.h>)
#include <Python/Python.h>
#else
#include <Python.h>
#endif

#include <dirent.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>

#define PATH_ROOM 2048
#define ENGINE_MODULE "formblocks_ios"

static int started = 0;

void fb_python_free(char *text) {
    free(text);
}

static void tell(char **error, const char *text) {
    if (*error == NULL) *error = strdup(text);
}

static int is_folder(const char *path) {
    struct stat info;
    return stat(path, &info) == 0 && S_ISDIR(info.st_mode);
}

static int find_library(const char *bundle, char *found, size_t room) {
    char lib[PATH_ROOM];
    snprintf(lib, sizeof lib, "%s/python/lib", bundle);
    DIR *folder = opendir(lib);
    if (folder == NULL) return 0;
    int ok = 0;
    struct dirent *entry;
    while (!ok && (entry = readdir(folder)) != NULL) {
        if (strncmp(entry->d_name, "python3.", 8) != 0) continue;
        int length = snprintf(found, room, "%s/%s", lib, entry->d_name);
        ok = length > 0 && (size_t)length < room && is_folder(found);
    }
    closedir(folder);
    return ok;
}

static PyStatus add_path(PyConfig *config, const char *path) {
    wchar_t *wide = Py_DecodeLocale(path, NULL);
    if (wide == NULL) return PyStatus_NoMemory();
    PyStatus status = PyWideStringList_Append(&config->module_search_paths, wide);
    PyMem_RawFree(wide);
    return status;
}

static PyStatus begin(const char *bundle, const char *library) {
    char path[PATH_ROOM];
    PyPreConfig before;
    PyPreConfig_InitIsolatedConfig(&before);
    before.utf8_mode = 1;
    PyStatus status = Py_PreInitialize(&before);
    if (PyStatus_Exception(status)) return status;

    PyConfig config;
    PyConfig_InitIsolatedConfig(&config);
    config.write_bytecode = 0;
    config.buffered_stdio = 0;
    config.install_signal_handlers = 0;
#if defined(__APPLE__) && PY_VERSION_HEX >= 0x030E0000
    config.use_system_logger = 1;
#endif
    config.module_search_paths_set = 1;

    snprintf(path, sizeof path, "%s/python", bundle);
    status = PyConfig_SetBytesString(&config, &config.home, path);
    if (!PyStatus_Exception(status)) status = add_path(&config, library);
    if (!PyStatus_Exception(status)) {
        snprintf(path, sizeof path, "%s/lib-dynload", library);
        status = add_path(&config, path);
    }
    if (!PyStatus_Exception(status)) {
        snprintf(path, sizeof path, "%s/app", bundle);
        status = add_path(&config, path);
    }
    if (!PyStatus_Exception(status)) {
        snprintf(path, sizeof path, "%s/app_packages", bundle);
        status = add_path(&config, path);
    }
    if (!PyStatus_Exception(status)) status = Py_InitializeFromConfig(&config);
    PyConfig_Clear(&config);
    return status;
}

int fb_python_start(const char *bundle, char **error) {
    *error = NULL;
    if (started) return 1;
    char library[PATH_ROOM];
    if (strlen(bundle) > PATH_ROOM / 2 || !find_library(bundle, library, sizeof library)) {
        tell(error, "This copy of the app was built without Python inside it. Run setup/ios again, then build it once more in Xcode.");
        return 0;
    }
    signal(SIGPIPE, SIG_IGN);
    PyStatus status = begin(bundle, library);
    if (PyStatus_Exception(status)) {
        char text[512];
        snprintf(text, sizeof text, "Python did not start: %s", status.err_msg != NULL ? status.err_msg : "no reason given");
        tell(error, text);
        return 0;
    }
    PyEval_SaveThread();
    started = 1;
    return 1;
}

static void tell_exception(char **error) {
    PyObject *raised = PyErr_GetRaisedException();
    if (raised == NULL) {
        tell(error, "The engine gave no reason.");
        return;
    }
    PyObject *text = PyObject_Str(raised);
    const char *words = text != NULL ? PyUnicode_AsUTF8(text) : NULL;
    tell(error, words != NULL && words[0] != '\0' ? words : Py_TYPE(raised)->tp_name);
    Py_XDECREF(text);
    PyErr_Clear();
    PyErr_DisplayException(raised);
    Py_DECREF(raised);
}

static PyObject *arguments(const char *const *given, int count) {
    PyObject *all = PyTuple_New(count);
    for (int i = 0; all != NULL && i < count; i++) {
        PyObject *one = PyUnicode_FromString(given[i]);
        if (one == NULL || PyTuple_SetItem(all, i, one) != 0) Py_CLEAR(all);
    }
    return all;
}

char *fb_python_call(const char *function, const char *first, const char *second, const char *third, char **error) {
    *error = NULL;
    if (!started) {
        tell(error, "Python is not running.");
        return NULL;
    }
    const char *given[3] = {first, second, third};
    int count = 0;
    while (count < 3 && given[count] != NULL) count++;

    char *answer = NULL;
    PyGILState_STATE held = PyGILState_Ensure();
    PyObject *module = PyImport_ImportModule(ENGINE_MODULE);
    PyObject *call = module != NULL ? PyObject_GetAttrString(module, function) : NULL;
    PyObject *all = call != NULL ? arguments(given, count) : NULL;
    PyObject *said = all != NULL ? PyObject_Call(call, all, NULL) : NULL;
    if (said != NULL) {
        const char *words = PyUnicode_Check(said) ? PyUnicode_AsUTF8(said) : "";
        if (words != NULL) answer = strdup(words);
    }
    if (answer == NULL) tell_exception(error);
    Py_XDECREF(said);
    Py_XDECREF(all);
    Py_XDECREF(call);
    Py_XDECREF(module);
    PyGILState_Release(held);
    return answer;
}
