{{- define "wagerweave.secretEnv" -}}
- name: {{ .key }}
  valueFrom:
    secretKeyRef:
      name: {{ .root.Values.existingSecret | quote }}
      key: {{ .key }}
{{- end }}

{{- define "wagerweave.databaseEnv" -}}
{{ include "wagerweave.secretEnv" (dict "root" .root "key" "POSTGRES_PASSWORD") }}
- name: {{ .key }}
  value: postgres://wagerweave:$(POSTGRES_PASSWORD)@postgres:5432/wagerweave_sandbox?sslmode=disable
{{- end }}

{{- define "wagerweave.gamesOrigin" -}}
{{ printf "%s://%s" (ternary "https" "http" (ne .Values.ingress.tlsSecret "")) .Values.ingress.gamesHost }}
{{- end }}
