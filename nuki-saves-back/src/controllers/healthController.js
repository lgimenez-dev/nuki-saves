const healthController = {
  check(_req, res) {
    res.json({ status: 'ok' });
  },
};

export default healthController;
