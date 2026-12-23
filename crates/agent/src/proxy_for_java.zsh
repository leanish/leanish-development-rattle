if [[ -n "${HTTPS_PROXY:-}" ]]; then
  _p=${HTTPS_PROXY#*://}; _p=${_p%%/*}
  _cred=; [[ $_p == *@* ]] && { _cred=${_p%@*}; _p=${_p##*@}; }
  _h=${_p%:*}; _port=${_p##*:}
  _o="-Djdk.http.auth.tunneling.disabledSchemes= -Djdk.http.auth.proxying.disabledSchemes= -Dhttp.nonProxyHosts=localhost|127.0.0.1"
  for _s in http https; do
    _o="$_o -D$_s.proxyHost=$_h -D$_s.proxyPort=$_port"
    [[ -n $_cred ]] && _o="$_o -D$_s.proxyUser=${_cred%%:*} -D$_s.proxyPassword=${_cred#*:}"
  done
  export JAVA_TOOL_OPTIONS="${JAVA_TOOL_OPTIONS:-} $_o"
  unset _p _cred _h _port _o _s
fi
