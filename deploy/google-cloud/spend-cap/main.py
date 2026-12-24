"""The hard monthly cap.

A Google Cloud budget only sends messages. This receives them, and once the
month's cost passes the budget it takes billing off the project. Everything in
the project stops, and nothing more can be charged. A person has to turn it
back on.
"""
import base64
import json
import os
import urllib.request

import functions_framework

PROJECT = os.environ["CAP_PROJECT"]
BILLING = f"https://cloudbilling.googleapis.com/v1/projects/{PROJECT}/billingInfo"
TOKEN = "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token"


def call(url, headers, body=None):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(url, data=data, headers=headers, method="PUT" if data else "GET")
    with urllib.request.urlopen(request, timeout=30) as reply:
        return json.load(reply)


def over(message):
    """True only when a budget message reports more than the budget."""
    cost, budget = message.get("costAmount"), message.get("budgetAmount")
    return isinstance(cost, (int, float)) and isinstance(budget, (int, float)) and budget > 0 and cost > budget


@functions_framework.cloud_event
def enforce(event):
    message = json.loads(base64.b64decode(event.data["message"]["data"]))
    print(json.dumps({"severity": "INFO", "message": f"Cost {message.get('costAmount')} of {message.get('budgetAmount')} this month"}))
    if not over(message):
        return
    token = call(TOKEN, {"Metadata-Flavor": "Google"})["access_token"]
    reply = call(BILLING, {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}, {"billingAccountName": ""})
    # Raise if it is still on, so the message is delivered again.
    if reply.get("billingEnabled"):
        raise RuntimeError("Billing is still on")
    print(json.dumps({"severity": "CRITICAL", "message": f"Monthly cap passed. Billing is off for {PROJECT}."}))
