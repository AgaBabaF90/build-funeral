/**
 * Shell integration. The hook only starts Node when it might matter:
 * after a nonzero exit, or after a success while some streak is open
 * (the marker file exists). Ordinary successful commands cost one stat().
 */
const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export function hookScript(shell: string, invoke: string[], marker: string): string {
  const run = invoke.map(sq).join(' ');
  const m = sq(marker);
  switch (shell) {
    case 'zsh':
      return `# Build Funeral shell hook (zsh)
__bf_preexec() { __bf_cmd="$1"; }
__bf_precmd() {
  local __bf_code=$?
  if [[ -n "$__bf_cmd" ]]; then
    local __bf_c="$__bf_cmd"; __bf_cmd=""
    if (( __bf_code != 0 )) || [[ -e ${m} ]]; then
      ${run} hook "$__bf_code" "$__bf_c"
    fi
  fi
  return $__bf_code
}
autoload -Uz add-zsh-hook
add-zsh-hook preexec __bf_preexec
add-zsh-hook precmd __bf_precmd
`;
    case 'bash':
      return `# Build Funeral shell hook (bash)
__bf_armed=1
__bf_preexec() {
  [[ -n "$COMP_LINE" || -z "$__bf_armed" ]] && return
  [[ "$BASH_COMMAND" == __bf_* ]] && return
  __bf_armed=""
  __bf_cmd=$(HISTTIMEFORMAT= builtin history 1 | sed 's/^ *[0-9]* *//')
}
__bf_precmd() {
  local __bf_code=$?
  if [[ -n "$__bf_cmd" ]]; then
    local __bf_c="$__bf_cmd"; __bf_cmd=""
    if (( __bf_code != 0 )) || [[ -e ${m} ]]; then
      ${run} hook "$__bf_code" "$__bf_c"
    fi
  fi
  __bf_armed=1
  return $__bf_code
}
if declare -p preexec_functions >/dev/null 2>&1; then
  preexec_functions+=(__bf_preexec_bp); __bf_preexec_bp() { __bf_cmd="$1"; __bf_armed=""; }
  precmd_functions+=(__bf_precmd)
else
  trap '__bf_preexec' DEBUG
  PROMPT_COMMAND="__bf_precmd\${PROMPT_COMMAND:+;$PROMPT_COMMAND}"
fi
`;
    case 'fish':
      return `# Build Funeral shell hook (fish)
function __bf_postexec --on-event fish_postexec
  set -l __bf_code $status
  if test $__bf_code -ne 0; or test -e ${m}
    ${run} hook $__bf_code "$argv[1]"
  end
end
`;
    default:
      throw new Error(`Unsupported shell "${shell}". Use zsh, bash or fish, or wrap commands: funeral -- <cmd>`);
  }
}
