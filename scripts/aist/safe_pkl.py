"""Loads AIST++ motion pickles with a restricted unpickler: only numpy arrays, never arbitrary code."""
import pickle, sys

ALLOWED = {("numpy.core.multiarray", "_reconstruct"), ("numpy", "ndarray"), ("numpy", "dtype"),
           ("numpy.core.multiarray", "scalar"), ("numpy._core.multiarray", "_reconstruct"), ("numpy._core.multiarray", "scalar")}


class Safe(pickle.Unpickler):
    def find_class(self, module, name):
        if (module, name) in ALLOWED:
            return super().find_class(module, name)
        raise pickle.UnpicklingError(f"blocked {module}.{name}")


def load(path):
    with open(path, "rb") as f:
        return Safe(f, encoding="latin1").load()


if __name__ == "__main__":
    for k, v in load(sys.argv[1]).items():
        print(k, getattr(v, "shape", v))
