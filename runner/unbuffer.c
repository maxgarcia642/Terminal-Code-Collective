/*
 * unbuffer.c — linked next to a C or C++ program by the local runner.
 *
 * A C program writes its prompts through stdio. Attached to a console, stdio
 * sends each prompt at once; attached to a pipe (which is what a program run
 * from a web page gets), it holds output back until 4 KB have piled up, so
 * "Enter a number: " would not appear until after the number was typed.
 *
 * This file turns that buffering off before main() starts. It is a separate
 * translation unit: the program's own source is compiled exactly as written.
 */
#include <stdio.h>

static void tcc_unbuffer_stdio(void) {
  setvbuf(stdout, NULL, _IONBF, 0);
  setvbuf(stderr, NULL, _IONBF, 0);
}

#if defined(_MSC_VER)
/* MSVC runs the function pointers in the .CRT$XCU section before main(). */
#pragma section(".CRT$XCU", read)
#ifdef __cplusplus
extern "C" {
#endif
__declspec(allocate(".CRT$XCU")) void (*tcc_unbuffer_stdio_init)(void) = tcc_unbuffer_stdio;
#ifdef __cplusplus
}
#endif
#if defined(_M_IX86)
#pragma comment(linker, "/include:_tcc_unbuffer_stdio_init")
#else
#pragma comment(linker, "/include:tcc_unbuffer_stdio_init")
#endif
#else
__attribute__((constructor)) static void tcc_unbuffer_stdio_ctor(void) { tcc_unbuffer_stdio(); }
#endif
