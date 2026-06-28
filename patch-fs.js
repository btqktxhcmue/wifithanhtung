const fs = require('fs');

// Patch readlinkSync
const originalReadlinkSync = fs.readlinkSync;
fs.readlinkSync = function (path, options) {
  try {
    return originalReadlinkSync(path, options);
  } catch (err) {
    if (err.code === 'EISDIR' || err.code === 'EINVAL') {
      let isSymlink = false;
      try {
        isSymlink = fs.lstatSync(path).isSymbolicLink();
      } catch (statErr) {}
      if (!isSymlink) {
        const newErr = new Error(`EINVAL: invalid argument, readlink '${path}'`);
        newErr.code = 'EINVAL';
        newErr.errno = -4071;
        throw newErr;
      }
    }
    throw err;
  }
};

// Patch readlink
const originalReadlink = fs.readlink;
fs.readlink = function (path, options, callback) {
  let cb = callback;
  let opt = options;
  if (typeof options === 'function') {
    cb = options;
    opt = {};
  }
  originalReadlink(path, opt, (err, linkString) => {
    if (err && (err.code === 'EISDIR' || err.code === 'EINVAL')) {
      let isSymlink = false;
      try {
        isSymlink = fs.lstatSync(path).isSymbolicLink();
      } catch (statErr) {}
      if (!isSymlink) {
        const newErr = new Error(`EINVAL: invalid argument, readlink '${path}'`);
        newErr.code = 'EINVAL';
        newErr.errno = -4071;
        return cb(newErr);
      }
    }
    cb(err, linkString);
  });
};

// Patch fs/promises readlink
if (fs.promises && fs.promises.readlink) {
  const originalPromisesReadlink = fs.promises.readlink;
  fs.promises.readlink = async function (path, options) {
    try {
      return await originalPromisesReadlink(path, options);
    } catch (err) {
      if (err.code === 'EISDIR' || err.code === 'EINVAL') {
        let isSymlink = false;
        try {
          isSymlink = fs.lstatSync(path).isSymbolicLink();
        } catch (statErr) {}
        if (!isSymlink) {
          const newErr = new Error(`EINVAL: invalid argument, readlink '${path}'`);
          newErr.code = 'EINVAL';
          newErr.errno = -4071;
          throw newErr;
        }
      }
      throw err;
    }
  };
}
