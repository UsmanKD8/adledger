"""
Draws the data flow diagrams (Gane-Sarson notation) as SVG files.
Run from the project folder:  python database/diagrams/make_dfd.py
"""
from html import escape
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "frontend" / "assets" / "diagrams"
STYLE = """
text{font-family:"Segoe UI",Arial,sans-serif;font-size:14px;fill:#1c2333}
.title{font-size:22px;font-weight:700}.note{fill:#4a5268;font-size:13px}
.ext{fill:#1c2333}.extT{fill:#fff;font-weight:700;text-anchor:middle}
.proc{fill:#e6eff7;stroke:#0b4f8a;stroke-width:1.8}.band{fill:#0b4f8a}.procN{fill:#fff;font-weight:700;text-anchor:middle;font-size:13px}
.procT{font-weight:600;text-anchor:middle}
.store{fill:#fff7ed}.storeL{fill:none;stroke:#c2410c;stroke-width:1.8}.storeN{font-weight:700;fill:#9a3412}
.flow{fill:none;stroke:#4a5268;stroke-width:1.6}
.lab{font-size:13px;text-anchor:middle;paint-order:stroke;stroke:#fff;stroke-width:5px;stroke-linejoin:round}
.txn{fill:#f0fdf4;stroke:#16a34a;stroke-width:1.6;stroke-dasharray:7 5}.txnT{fill:#166534;font-weight:600;font-size:13px}
"""


class Diagram:
    def __init__(self, title, note, width, height):
        self.size = (width, height)
        self.parts = [f'<text x="40" y="42" class="title">{escape(title)}</text>',
                      f'<text x="40" y="{height - 22}" class="note">{escape(note)}</text>']

    def lines(self, x, y, text, cls):
        rows = text.split("\n")
        for i, row in enumerate(rows):
            self.parts.append(f'<text x="{x}" y="{y + 5 + (i - (len(rows) - 1) / 2) * 18}" class="{cls}">{escape(row)}</text>')

    def external(self, x, y, w, h, name):
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" class="ext"/>')
        self.lines(x + w / 2, y + h / 2, name, "extT")

    def process(self, x, y, w, h, number, name):
        self.parts.append(
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" class="proc"/>'
            f'<path d="M{x},{y + 26} V{y + 12} Q{x},{y} {x + 12},{y} H{x + w - 12} Q{x + w},{y} {x + w},{y + 12} V{y + 26} Z" class="band"/>'
            f'<text x="{x + w / 2}" y="{y + 18}" class="procN">{number}</text>')
        self.lines(x + w / 2, y + 26 + (h - 26) / 2, name, "procT")

    def store(self, x, y, w, h, number, name):
        self.parts.append(
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" class="store"/>'
            f'<path d="M{x + w},{y} H{x} V{y + h} H{x + w} M{x + 40},{y} V{y + h}" class="storeL"/>'
            f'<text x="{x + 10}" y="{y + h / 2 + 5}" class="storeN">{number}</text>')
        rows = name.split("\n")
        for i, row in enumerate(rows):
            self.parts.append(f'<text x="{x + 50}" y="{y + h / 2 + 5 + (i - (len(rows) - 1) / 2) * 18}">{escape(row)}</text>')

    def flow(self, points, label, at=None, both=False):
        """An arrow through the points; the label sits on the first segment unless `at` is given."""
        path = " L".join(f"{x},{y}" for x, y in points)
        start = ' marker-start="url(#a)"' if both else ""
        self.parts.append(f'<path d="M{path}" class="flow" marker-end="url(#a)"{start}/>')
        (x1, y1), (x2, y2) = points[0], points[1]
        x, y = at or ((x1 + x2) / 2, (y1 + y2) / 2 - 13)
        self.lines(x, y, label, "lab")

    def save(self, name):
        w, h = self.size
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / f"{name}.svg").write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><style>{STYLE}</style>'
            '<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">'
            '<path d="M0,0 L10,5 L0,10 Z" fill="#4a5268"/></marker></defs>'
            f'<rect width="{w}" height="{h}" fill="#fff"/>{"".join(self.parts)}</svg>', encoding="utf8", newline="\n")


KEY = "Dark box = external entity · rounded box = process · open box = data store · arrow = data flow."


def level_0():
    d = Diagram("AdLedger – DFD Level 0 (context diagram)", KEY + " Agency staff = Admin, Manager, Sales and the five team roles.", 1300, 640)
    d.external(60, 190, 190, 150, "Customer")
    d.external(1050, 190, 190, 150, "Agency staff")
    d.external(555, 490, 190, 80, "Developer")
    d.process(540, 160, 220, 210, "0", "AdLedger\nCampaign-to-Revenue\nIntelligence Platform")
    d.flow([(250, 215), (540, 215)], "sign-up and login details, payment")
    d.flow([(540, 300), (250, 300)], "campaign results, invoices,\npayment result", (395, 273))
    d.flow([(1050, 215), (760, 215)], "login details, clients, campaigns,\nad spend, leads, sales,\ninvoices, payments", (905, 178))
    d.flow([(760, 310), (1050, 310)], "dashboards and reports")
    d.flow([(600, 490), (600, 370)], "login details,\ndemo request, design", (535, 430))
    d.flow([(700, 370), (700, 490)], "transaction steps,\ndatabase status", (770, 430))
    d.save("dfd-level-0")


def level_1():
    d = Diagram("AdLedger – DFD Level 1", KEY + " A box drawn twice is the same entity or store. "
                "Admin is agency staff and may also use process 6.0.", 1500, 1310)
    px, pw, sx, sw = 480, 230, 930, 250
    d.external(40, 90, 170, 45, "Customer")
    d.external(40, 147, 170, 45, "Developer")
    d.external(40, 205, 170, 400, "Agency staff")
    d.external(40, 625, 170, 240, "Customer")
    d.external(40, 885, 170, 60, "Agency staff")
    d.external(40, 985, 170, 250, "Developer")

    d.process(px, 90, pw, 135, "1.0", "Accounts and login")
    d.process(px, 265, pw, 110, "2.0", "Campaigns and\nad spend")
    d.process(px, 415, pw, 110, "3.0", "Leads and sales")
    d.process(px, 565, pw, 140, "4.0", "Billing and payments")
    d.process(px, 770, pw, 170, "5.0", "Reports and\ndashboards")
    d.process(px, 985, pw, 120, "6.0", "Transaction\nmonitoring")
    d.process(px, 1135, pw, 100, "7.0", "Website Editor")

    d.store(sx, 90, sw, 60, "D1", "Users")
    d.store(sx, 265, sw, 60, "D2", "Clients and campaigns")
    d.store(sx, 415, sw, 60, "D3", "Leads and sales")
    d.store(sx, 565, sw, 70, "D4", "Invoices and payments")
    d.store(sx, 770, sw, 44, "D2", "Clients and campaigns")
    d.store(sx, 833, sw, 44, "D3", "Leads and sales")
    d.store(sx, 896, sw, 44, "D4", "Invoices and payments")
    d.store(sx, 985, sw, 44, "D4", "Invoices and payments")
    d.store(sx, 1138, sw, 44, "D6", "Site settings")
    d.store(1290, 90, 170, 1145, "D5", "Transaction\nlog")

    L, R = px, px + pw
    d.flow([(210, 115), (L, 115)], "sign-up and login details")
    d.flow([(210, 170), (L, 170)], "login details")
    d.flow([(210, 213), (L, 213)], "login details, accounts")
    d.flow([(210, 325), (L, 325)], "clients, campaigns, ad spend")
    d.flow([(210, 475), (L, 475)], "leads, follow-ups, sales")
    d.flow([(210, 590), (L, 590)], "invoices, payments")
    d.flow([(210, 650), (L, 650)], "payment")
    d.flow([(L, 690), (210, 690)], "payment result")
    d.flow([(L, 835), (210, 835)], "campaign results, invoices")
    d.flow([(L, 915), (210, 915)], "dashboards and reports")
    d.flow([(210, 1020), (L, 1020)], "demo request")
    d.flow([(L, 1080), (210, 1080)], "transaction steps, database status")

    d.flow([(R, 120), (sx, 120)], "account, role", both=True)
    d.flow([(R, 175), (870, 175), (870, 282), (sx, 282)], "new company", (790, 162))
    d.flow([(R, 310), (sx, 310)], "clients, campaigns,\nspend", (790, 288), both=True)
    d.flow([(R, 445), (sx, 445)], "leads, sales", both=True)
    d.flow([(R, 600), (sx, 600)], "invoices, payments", both=True)
    for y in (213, 360, 510, 675):
        d.flow([(R, y), (1290, y)], "transaction steps", (1180 if y == 213 else 820, y - 13))
    d.flow([(sx, 792), (R, 792)], "campaigns, spend")
    d.flow([(sx, 855), (R, 855)], "leads, revenue")
    d.flow([(sx, 918), (R, 918)], "balances, due dates")
    d.flow([(R, 1007), (sx, 1007)], "demo invoice, payment")
    d.flow([(1290, 1075), (R, 1075)], "transaction steps", both=True)
    d.flow([(210, 1160), (L, 1160)], "colours, texts, menus")
    d.flow([(L, 1215), (210, 1215)], "design now in use")
    d.flow([(R, 1160), (sx, 1160)], "settings", both=True)
    d.flow([(R, 1215), (1290, 1215)], "transaction steps")
    d.save("dfd-level-1")


def level_2():
    d = Diagram("AdLedger – DFD Level 2: process 4.0 Billing and payments",
                KEY + " Steps inside the dashed box are one database transaction: all are saved, or none.", 1620, 800)
    d.parts.append('<rect x="300" y="290" width="760" height="225" rx="12" class="txn"/>'
                   '<text x="316" y="312" class="txnT">One transaction (BEGIN … COMMIT or ROLLBACK)</text>')
    d.external(40, 90, 170, 320, "Agency staff")
    d.external(40, 440, 170, 190, "Customer")
    d.process(330, 90, 190, 140, "4.1", "Create invoice")
    d.process(330, 355, 190, 135, "4.2", "Lock invoice and\ncheck payment")
    d.process(590, 355, 190, 135, "4.3", "Save payment")
    d.process(850, 355, 190, 135, "4.4", "Update invoice\nstatus (trigger)")
    d.process(1150, 355, 190, 135, "4.5", "Write\ntransaction log")
    d.store(760, 85, 260, 44, "D2", "Clients and campaigns")
    d.store(760, 145, 260, 44, "D4", "Invoices and payments")
    d.store(330, 590, 710, 56, "D4", "Invoices and payments")
    d.store(1430, 395, 160, 56, "D5", "Transaction\nlog")

    d.flow([(210, 160), (330, 160)], "invoice\ndetails", (266, 140))
    d.flow([(760, 107), (520, 107)], "client")
    d.flow([(520, 167), (760, 167)], "new invoice")
    d.flow([(520, 215), (1280, 215), (1280, 355)], "invoice steps")
    d.flow([(210, 385), (330, 385)], "payment", (255, 372))
    d.flow([(210, 465), (330, 465)], "payment", (255, 452))
    d.flow([(470, 355), (470, 335), (1200, 335), (1200, 355)], "refused payment, ROLLBACK", (915, 321))
    d.flow([(520, 425), (590, 425)], "valid\npayment", (555, 396))
    d.flow([(780, 425), (850, 425)], "saved\npayment", (815, 396))
    d.flow([(1040, 425), (1150, 425)], "steps,\nCOMMIT", (1095, 396))
    d.flow([(1340, 425), (1430, 425)], "steps", (1385, 411))
    d.flow([(425, 590), (425, 490)], "invoice, amount paid", (425, 550))
    d.flow([(685, 490), (685, 590)], "payment", (685, 550))
    d.flow([(945, 490), (945, 590)], "new status", (945, 550))
    d.flow([(1245, 490), (1245, 700), (125, 700), (125, 630)], "payment result", (685, 687))
    d.save("dfd-level-2")


if __name__ == "__main__":
    level_0()
    level_1()
    level_2()
    print("Saved in", OUT)
