# ChamTerm starts bash with this in place of the user's startup files. It runs those, and has bash say at each prompt
# that the last command has finished and that a prompt begins (OSC 133 D and A).
if [ -n "$CHAMTERM_LOGIN" ]; then
  # What a login shell reads. bash takes no file of ours for one.
  unset CHAMTERM_LOGIN
  [ -r /etc/profile ] && . /etc/profile
  if [ -r ~/.bash_profile ]; then . ~/.bash_profile
  elif [ -r ~/.bash_login ]; then . ~/.bash_login
  elif [ -r ~/.profile ]; then . ~/.profile
  fi
elif [ -r ~/.bashrc ]; then
  . ~/.bashrc
fi

# Leaves the exit code as it was, for a prompt that shows it.
__chamterm_prompt() {
  local code=$?
  printf '\e]133;D\a\e]133;A\a'
  return $code
}
PROMPT_COMMAND="__chamterm_prompt${PROMPT_COMMAND:+; $PROMPT_COMMAND}"
