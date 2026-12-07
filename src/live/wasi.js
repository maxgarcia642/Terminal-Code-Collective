/**
 * wasi.js — the smallest WASI (wasi_snapshot_preview1) host that runs the C++
 * collective, with stdin that blocks until the viewer types a line.
 *
 * The C++ program is compiled ahead of time to WebAssembly (see
 * scripts/build-cpp-wasm.sh). Its import list is exactly eight functions, all
 * implemented here; anything else it asked for would fail loudly at
 * instantiation rather than misbehave at run time.
 *
 * Kept free of browser globals so the same code is unit-tested under Node
 * (tests/unit/wasi.test.js), where the real binary is run and its output
 * compared byte-for-byte with the natively compiled program.
 */

const ESUCCESS = 0;
const EBADF = 8;
const ESPIPE = 70;

const FILETYPE_CHARACTER_DEVICE = 2;

export class ProcExit extends Error {
  constructor(code) {
    super(`exit ${code}`);
    this.code = code;
  }
}

/**
 * @param {object} io
 * @param {() => Uint8Array | null} io.readStdin  blocks; returns bytes of one line, or null for end of input
 * @param {(fd: number, bytes: Uint8Array) => void} io.write
 */
export function createWasi(io) {
  let memory = null;
  let pending = new Uint8Array(0); // bytes of a line the program has not consumed yet

  const view = () => new DataView(memory.buffer);
  const bytes = () => new Uint8Array(memory.buffer);

  function iovecs(ptr, len) {
    const dv = view();
    const out = [];
    for (let i = 0; i < len; i++) {
      out.push({ buf: dv.getUint32(ptr + i * 8, true), len: dv.getUint32(ptr + i * 8 + 4, true) });
    }
    return out;
  }

  const imports = {
    fd_write(fd, iovsPtr, iovsLen, nwrittenPtr) {
      if (fd !== 1 && fd !== 2) return EBADF;
      let total = 0;
      const mem = bytes();
      for (const { buf, len } of iovecs(iovsPtr, iovsLen)) {
        if (len === 0) continue;
        io.write(fd, mem.slice(buf, buf + len));
        total += len;
      }
      view().setUint32(nwrittenPtr, total, true);
      return ESUCCESS;
    },

    fd_read(fd, iovsPtr, iovsLen, nreadPtr) {
      if (fd !== 0) return EBADF;
      if (pending.length === 0) {
        // null is end of input, reported as a zero-byte read. A later read
        // asks the viewer again, the way Ctrl+D behaves at a real terminal.
        const line = io.readStdin();
        if (line !== null) pending = line;
      }
      let total = 0;
      const mem = bytes();
      for (const { buf, len } of iovecs(iovsPtr, iovsLen)) {
        if (pending.length === 0) break;
        const n = Math.min(len, pending.length);
        mem.set(pending.subarray(0, n), buf);
        pending = pending.subarray(n);
        total += n;
      }
      view().setUint32(nreadPtr, total, true);
      return ESUCCESS;
    },

    fd_fdstat_get(fd, statPtr) {
      if (fd > 2) return EBADF;
      const dv = view();
      // A character device with no seek/tell rights is how wasi-libc decides
      // the stream is a terminal, which makes stdout line-buffered so prompts
      // appear before the program waits for an answer.
      dv.setUint8(statPtr, FILETYPE_CHARACTER_DEVICE);
      dv.setUint16(statPtr + 2, 0, true);
      dv.setBigUint64(statPtr + 8, 0n, true);
      dv.setBigUint64(statPtr + 16, 0n, true);
      return ESUCCESS;
    },

    fd_seek() {
      return ESPIPE;
    },

    fd_close() {
      return ESUCCESS;
    },

    environ_sizes_get(countPtr, sizePtr) {
      const dv = view();
      dv.setUint32(countPtr, 0, true);
      dv.setUint32(sizePtr, 0, true);
      return ESUCCESS;
    },

    environ_get() {
      return ESUCCESS;
    },

    proc_exit(code) {
      throw new ProcExit(code);
    },
  };

  return {
    imports: { wasi_snapshot_preview1: imports },
    /** Run `_start`; resolves to the exit code. */
    start(instance) {
      memory = instance.exports.memory;
      try {
        instance.exports._start();
        return 0;
      } catch (err) {
        if (err instanceof ProcExit) return err.code;
        throw err;
      }
    },
  };
}
