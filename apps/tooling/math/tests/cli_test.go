package math_test

import (
	"bytes"
	"errors"
	"os/exec"
	"path/filepath"
	"runtime"
	"testing"
)

func TestCLI(t *testing.T) {
	name := "simulate"
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	binary := filepath.Join(t.TempDir(), name)
	if output, err := exec.Command("go", "build", "-o", binary, "..").CombinedOutput(); err != nil {
		t.Fatalf("build simulator: %v\n%s", err, output)
	}

	args := []string{"-iters=20", "-mode=normal", "-seed=123"}
	a, err := exec.Command(binary, args...).Output()
	if err != nil {
		t.Fatal(err)
	}
	b, err := exec.Command(binary, args...).Output()
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(a, b) {
		t.Fatal("simulation is not reproducible")
	}
	missingProfile := filepath.Join(t.TempDir(), "missing.json")
	for _, arg := range []string{"-iters=0", "-mode=nope", "-profile=" + missingProfile} {
		var exit *exec.ExitError
		if err := exec.Command(binary, arg).Run(); !errors.As(err, &exit) || exit.ExitCode() != 1 {
			t.Errorf("expected exit status 1 for %s, got %v", arg, err)
		}
	}
}
