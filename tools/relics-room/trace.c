/* Renders room.glsl off screen and writes each light's layer as raw floats.
   gcc -O2 trace.c -o trace -lEGL -lepoxy && ./trace room.glsl 2560 1440 512 out
   Needs a GPU with OpenGL 4.3. Only used to make chrome/themes/relics/assets/light/
   and, with a scene number at the end, chrome/themes/manga/assets/panels/. */
#include <epoxy/gl.h>
#include <epoxy/egl.h>
#include <stdio.h>
#include <stdlib.h>
#define N 8
static char *slurp(const char *p) { FILE *f = fopen(p, "rb"); if (!f) { perror(p); exit(1); } fseek(f, 0, SEEK_END); long n = ftell(f); rewind(f); char *s = calloc(n + 1, 1); if (fread(s, 1, n, f) != (size_t)n) exit(1); fclose(f); return s; }
static GLuint sh(GLenum t, const char *s) { GLuint o = glCreateShader(t); glShaderSource(o, 1, &s, 0); glCompileShader(o); GLint ok; glGetShaderiv(o, GL_COMPILE_STATUS, &ok); if (!ok) { char l[8000]; glGetShaderInfoLog(o, 8000, 0, l); fprintf(stderr, "%s\n", l); exit(1); } return o; }
int main(int c, char **v) {
  if (c < 6) { fprintf(stderr, "trace shader width height samples outprefix\n"); return 1; }
  int W = atoi(v[2]), H = atoi(v[3]), S = atoi(v[4]);
  EGLDeviceEXT dev[8]; EGLint nd = 0; eglQueryDevicesEXT(8, dev, &nd);
  EGLDisplay d = eglGetPlatformDisplayEXT(EGL_PLATFORM_DEVICE_EXT, dev[0], 0);
  if (!eglInitialize(d, 0, 0)) { fprintf(stderr, "no EGL\n"); return 1; }
  eglBindAPI(EGL_OPENGL_API);
  EGLint a[] = { EGL_CONTEXT_MAJOR_VERSION, 4, EGL_CONTEXT_MINOR_VERSION, 3, EGL_NONE };
  EGLContext x = eglCreateContext(d, EGL_NO_CONFIG_KHR, 0, a);
  if (!eglMakeCurrent(d, EGL_NO_SURFACE, EGL_NO_SURFACE, x)) { fprintf(stderr, "no context\n"); return 1; }
  fprintf(stderr, "%s\n", glGetString(GL_RENDERER));
  GLuint p = glCreateProgram();
  glAttachShader(p, sh(GL_VERTEX_SHADER, "#version 430\nvoid main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(q,0,1);}"));
  glAttachShader(p, sh(GL_FRAGMENT_SHADER, slurp(v[1]))); glLinkProgram(p);
  GLint ok; glGetProgramiv(p, GL_LINK_STATUS, &ok); if (!ok) { char l[4000]; glGetProgramInfoLog(p, 4000, 0, l); fprintf(stderr, "%s\n", l); return 1; }
  GLuint va, fb, t[N]; GLenum db[N]; glGenVertexArrays(1, &va); glBindVertexArray(va);
  glGenFramebuffers(1, &fb); glBindFramebuffer(GL_FRAMEBUFFER, fb); glGenTextures(N, t);
  for (int i = 0; i < N; i++) { glBindTexture(GL_TEXTURE_2D, t[i]); glTexStorage2D(GL_TEXTURE_2D, 1, GL_RGBA32F, W, H); db[i] = GL_COLOR_ATTACHMENT0 + i; glFramebufferTexture2D(GL_FRAMEBUFFER, db[i], GL_TEXTURE_2D, t[i], 0); }
  glDrawBuffers(N, db); glViewport(0, 0, W, H); glClearColor(0, 0, 0, 0); glClear(GL_COLOR_BUFFER_BIT);
  glUseProgram(p); glUniform2f(glGetUniformLocation(p, "size"), W, H); GLint us = glGetUniformLocation(p, "seed"); glUniform1i(glGetUniformLocation(p, "scene"), c > 6 ? atoi(v[6]) : 0);
  glEnable(GL_BLEND); glBlendFunc(GL_ONE, GL_ONE); glEnable(GL_SCISSOR_TEST);
  for (int s = 0; s < S; s++) {
    glUniform1i(us, s);
    for (int y = 0; y < H; y += 240) for (int X = 0; X < W; X += 320) { glScissor(X, y, 320, 240); glDrawArrays(GL_TRIANGLES, 0, 3); glFinish(); }
    if (s % 32 == 31) fprintf(stderr, "%d/%d\n", s + 1, S);
  }
  float *px = malloc((size_t)W * H * 3 * 4);
  for (int i = 0; i < N; i++) {
    glReadBuffer(db[i]); glPixelStorei(GL_PACK_ALIGNMENT, 1); glReadPixels(0, 0, W, H, GL_RGB, GL_FLOAT, px);
    for (size_t k = 0; k < (size_t)W * H * 3; k++) px[k] /= S;
    char f[512]; snprintf(f, 512, "%s%d.f32", v[5], i); FILE *o = fopen(f, "wb"); fwrite(px, 4, (size_t)W * H * 3, o); fclose(o);
  }
  if (glGetError()) { fprintf(stderr, "GL error\n"); return 1; }
  return 0;
}
