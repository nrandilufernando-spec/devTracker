// Pop-up messages (snackbar) and confirm dialogs.
// They keep their own state here, so showing a message does NOT redraw the rest of the app.
import React, { useEffect, useState } from 'react';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';

let showToast = () => {};
let showConfirm = () => {};

/** Shows a short message in the bottom-right corner. kind = success | error | info | warning */
export function toast(text, kind = 'success') {
  showToast({ key: Date.now() + Math.random(), text, kind });
}

/** Shows a confirm dialog. Resolves to true (OK) or false (Cancel). */
export function confirm(message, { title = 'Please confirm', confirmText = 'OK', danger = false } = {}) {
  return new Promise((resolve) => showConfirm({ message, title, confirmText, danger, resolve }));
}

/** Render once, at the top of the app. */
export function FeedbackHost() {
  const [msg, setMsg] = useState(null);
  const [ask, setAsk] = useState(null);

  useEffect(() => {
    showToast = setMsg;
    showConfirm = setAsk;
    return () => { showToast = () => {}; showConfirm = () => {}; };
  }, []);

  const answer = (value) => {
    if (ask) ask.resolve(value);
    setAsk(null);
  };

  return (
    <>
      <Snackbar
        key={msg ? msg.key : undefined}
        open={!!msg}
        autoHideDuration={msg && msg.kind === 'error' ? 6000 : 2500}
        onClose={(e, reason) => { if (reason !== 'clickaway') setMsg(null); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        {msg ? <Alert severity={msg.kind} variant="filled" onClose={() => setMsg(null)}>{msg.text}</Alert> : <span />}
      </Snackbar>

      <Dialog open={!!ask} onClose={() => answer(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{ask && ask.title}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ whiteSpace: 'pre-line' }}>{ask && ask.message}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => answer(false)}>Cancel</Button>
          <Button variant="contained" color={ask && ask.danger ? 'error' : 'primary'} onClick={() => answer(true)} autoFocus>
            {ask && ask.confirmText}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
