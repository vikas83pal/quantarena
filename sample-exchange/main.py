"""
Sample Exchange — Minimal matching engine for testing QuantArena.
Implements a basic price-time priority order book with REST API.
"""
from http.server import HTTPServer, BaseHTTPRequestHandler
import json, time, threading, heapq
from collections import defaultdict

class OrderBook:
    def __init__(self):
        self.bids = []  # max-heap (negate price)
        self.asks = []  # min-heap
        self.orders = {}
        self.trades = []
        self.seq = 0
        self.lock = threading.Lock()

    def add_order(self, order):
        with self.lock:
            self.seq += 1
            oid = order.get('id', f'ord-{self.seq}')
            entry = {
                'id': oid, 'side': order['side'], 'type': order.get('type', 'LIMIT'),
                'price': float(order.get('price', 0)), 'quantity': int(order['quantity']),
                'remaining': int(order['quantity']), 'timestamp': time.time_ns(), 'seq': self.seq,
            }
            self.orders[oid] = entry

            if entry['type'] == 'MARKET':
                fills = self._match_market(entry)
                return {'order_id': oid, 'status': 'FILL' if fills else 'REJECT', 'fills': fills}
            elif entry['type'] == 'CANCEL':
                return self._cancel(order.get('cancelOrderId', ''))
            else:
                fills = self._match_limit(entry)
                if entry['remaining'] > 0:
                    if entry['side'] == 'BUY':
                        heapq.heappush(self.bids, (-entry['price'], entry['seq'], entry))
                    else:
                        heapq.heappush(self.asks, (entry['price'], entry['seq'], entry))
                status = 'FILL' if entry['remaining'] == 0 else ('PARTIAL_FILL' if fills else 'ACK')
                return {'order_id': oid, 'status': status, 'fills': fills}

    def _match_limit(self, order):
        fills = []
        if order['side'] == 'BUY':
            while self.asks and order['remaining'] > 0 and self.asks[0][0] <= order['price']:
                _, _, ask = self.asks[0]
                qty = min(order['remaining'], ask['remaining'])
                fills.append({'price': ask['price'], 'quantity': qty, 'maker': ask['id'], 'taker': order['id']})
                order['remaining'] -= qty
                ask['remaining'] -= qty
                if ask['remaining'] == 0: heapq.heappop(self.asks)
        else:
            while self.bids and order['remaining'] > 0 and -self.bids[0][0] >= order['price']:
                _, _, bid = self.bids[0]
                qty = min(order['remaining'], bid['remaining'])
                fills.append({'price': bid['price'], 'quantity': qty, 'maker': bid['id'], 'taker': order['id']})
                order['remaining'] -= qty
                bid['remaining'] -= qty
                if bid['remaining'] == 0: heapq.heappop(self.bids)
        self.trades.extend(fills)
        return fills

    def _match_market(self, order):
        fills = []
        book = self.asks if order['side'] == 'BUY' else self.bids
        while book and order['remaining'] > 0:
            price_key, _, resting = book[0]
            qty = min(order['remaining'], resting['remaining'])
            actual_price = -price_key if order['side'] == 'BUY' and price_key < 0 else (price_key if order['side'] != 'BUY' else -price_key)
            fills.append({'price': resting['price'], 'quantity': qty, 'maker': resting['id'], 'taker': order['id']})
            order['remaining'] -= qty
            resting['remaining'] -= qty
            if resting['remaining'] == 0: heapq.heappop(book)
        self.trades.extend(fills)
        return fills

    def _cancel(self, order_id):
        if order_id in self.orders:
            self.orders[order_id]['remaining'] = 0
            return {'order_id': order_id, 'status': 'CANCELLED'}
        return {'order_id': order_id, 'status': 'REJECT', 'error': 'Order not found'}


book = OrderBook()

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path == '/order':
            length = int(self.headers.get('Content-Length', 0))
            body = json.loads(self.rfile.read(length)) if length else {}
            result = book.add_order(body)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(result).encode())
        else:
            self.send_error(404)

    def do_GET(self):
        if self.path == '/health':
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({'status': 'ok', 'orders': len(book.orders)}).encode())
        else:
            self.send_error(404)

    def log_message(self, *args): pass  # Suppress logs for perf

if __name__ == '__main__':
    server = HTTPServer(('0.0.0.0', 8080), Handler)
    print('Sample exchange running on :8080')
    server.serve_forever()
