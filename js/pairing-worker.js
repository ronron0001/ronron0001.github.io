'use strict';
importScripts('pairing-model.js?v=2');
self.onmessage = self.Pairing.handleWorkerMessage;
