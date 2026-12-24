// Runs before the page is drawn, so a chosen look never flashes the other one first.
try {
  const look = localStorage.getItem('note-organizer:look')
  if (look === 'light' || look === 'dark') document.documentElement.dataset.look = look
} catch { /* follow the device */ }
