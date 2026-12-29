# ChamTerm starts zsh with ZDOTDIR set to this directory. This gives the user's own back before zsh reads anything else
# there, and has zsh say at each prompt that the last command has finished and that a prompt begins (OSC 133 D and A).
if [[ -n "${CHAMTERM_ZDOTDIR+set}" ]]; then
  export ZDOTDIR="$CHAMTERM_ZDOTDIR"
  unset CHAMTERM_ZDOTDIR
else
  unset ZDOTDIR
fi

if [[ -o interactive ]]; then
  __chamterm_prompt() {
    builtin printf '\e]133;D\a\e]133;A\a'
    # Windows cannot say where a shell in WSL is.
    if [[ -n "$WSL_DISTRO_NAME" ]]; then
      if [[ "$PWD" != "$__chamterm_at" ]]; then
        typeset -g __chamterm_at="$PWD" __chamterm_path="$(wslpath -w "$PWD" 2>/dev/null)"
      fi
      builtin printf '\e]9;9;%s\a' "$__chamterm_path"
    fi
  }
  typeset -ga precmd_functions
  precmd_functions+=(__chamterm_prompt)
fi

if [[ -r "${ZDOTDIR:-$HOME}/.zshenv" ]]; then
  source "${ZDOTDIR:-$HOME}/.zshenv"
fi
