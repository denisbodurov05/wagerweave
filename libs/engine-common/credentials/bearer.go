// Package credentials handles opaque, high-entropy service and session tokens.
package credentials

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"strings"
)

func Generate() string {
	var bytes [32]byte
	_, _ = rand.Read(bytes[:])
	return base64.RawURLEncoding.EncodeToString(bytes[:])
}

func Valid(token string) bool {
	if len(token) < 32 || len(token) > 128 {
		return false
	}
	for _, c := range token {
		if !(c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '-' || c == '_') {
			return false
		}
	}
	return true
}

func Bearer(header string) (string, bool) {
	scheme, token, ok := strings.Cut(header, " ")
	return token, ok && strings.EqualFold(scheme, "Bearer") && Valid(token)
}

func Digest(token string) []byte {
	digest := sha256.Sum256([]byte(token))
	return digest[:]
}
