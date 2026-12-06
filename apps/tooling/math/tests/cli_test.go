package math_test

import (
	"bytes"
	"encoding/json"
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

	single, err := exec.Command(binary, "-iters=1", "-mode=normal", "-seed=123").Output()
	if err != nil {
		t.Fatal(err)
	}
	var oneRound, multipleRounds map[string]json.RawMessage
	if err := json.Unmarshal(single, &oneRound); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(a, &multipleRounds); err != nil {
		t.Fatal(err)
	}
	if oneRound["rtpPercent"] == nil {
		t.Fatal("one round should still report observed RTP")
	}
	for _, field := range []string{"standardDeviationPerChargedWager", "rtp95ConfidenceInterval"} {
		if oneRound[field] != nil || multipleRounds[field] == nil {
			t.Errorf("%s should be present only for samples of at least two rounds", field)
		}
	}

	missingProfile := filepath.Join(t.TempDir(), "missing.json")
	for _, arg := range []string{"-iters=0", "-mode=nope", "-profile=" + missingProfile} {
		var exit *exec.ExitError
		if err := exec.Command(binary, arg).Run(); !errors.As(err, &exit) || exit.ExitCode() != 1 {
			t.Errorf("expected exit status 1 for %s, got %v", arg, err)
		}
	}
}
