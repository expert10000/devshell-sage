"""Loopback HTTP entry point for the bounded, candidate Sage exact broker."""

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import urlsplit

from sage_exact_broker import SageExactBroker


def handler_for(broker):
    class Handler(BaseHTTPRequestHandler):
        def reply(self, status, value):
            data = json.dumps(value, separators=(',', ':')).encode()
            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            parts = urlsplit(self.path).path.strip('/').split('/')
            try:
                if parts == ['v1', 'providers']:
                    return self.reply(200, broker.discover())
                if len(parts) == 3 and parts[:2] == ['v1', 'jobs']:
                    with broker.lock:
                        job = broker.jobs.get(parts[2])
                        if job is None:
                            raise KeyError(parts[2])
                        return self.reply(200, broker.snapshot(job))
                if len(parts) == 5 and parts[:2] == ['v1', 'jobs'] and parts[3] == 'artifacts':
                    data = broker.artifact(parts[2], parts[4])
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/json')
                    self.send_header('Content-Length', str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                    return
                return self.reply(404, {'error': 'Unknown route.'})
            except KeyError:
                return self.reply(404, {'error': 'Job not found.'})
            except (ValueError, OSError) as error:
                return self.reply(409, {'error': str(error)})

        def do_POST(self):
            parts = urlsplit(self.path).path.strip('/').split('/')
            try:
                if parts == ['v1', 'jobs']:
                    size = int(self.headers.get('Content-Length', '0'))
                    if not 0 < size <= 65536:
                        raise ValueError('Request exceeds 64 KiB.')
                    return self.reply(202, broker.submit(json.loads(self.rfile.read(size))))
                if len(parts) == 4 and parts[:2] == ['v1', 'jobs'] and parts[3] == 'cancel':
                    return self.reply(200, broker.cancel(parts[2]))
                if len(parts) == 4 and parts[:2] == ['v1', 'jobs'] and parts[3] == 'promote':
                    return self.reply(200, broker.promote(parts[2]))
                return self.reply(404, {'error': 'Unknown route.'})
            except KeyError:
                return self.reply(404, {'error': 'Job not found.'})
            except (ValueError, OSError, json.JSONDecodeError) as error:
                return self.reply(400, {'error': str(error)})

        def log_message(self, _format, *_args):
            pass

    return Handler


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=('verify', 'serve'))
    parser.add_argument('--config', required=True)
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    config = json.loads(Path(args.config).read_text(encoding='utf-8'))
    broker = SageExactBroker(config)
    if args.command == 'verify':
        print(json.dumps(broker.discover(), indent=2))
        return
    with ThreadingHTTPServer(('127.0.0.1', args.port), handler_for(broker)) as server:
        print(f'Sage broker listening on http://127.0.0.1:{server.server_port}', flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
