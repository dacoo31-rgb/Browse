import sys
from urllib.parse import quote_plus

from PyQt6.QtCore import QUrl
from PyQt6.QtGui import QKeySequence, QShortcut
from PyQt6.QtWebEngineWidgets import QWebEngineView
from PyQt6.QtWidgets import QApplication, QLineEdit, QMainWindow, QTabWidget, QToolBar

HOME = "https://duckduckgo.com"


class Page(QWebEngineView):
    def __init__(self, browser):
        super().__init__()
        self.browser = browser

    def createWindow(self, _type):  # links that open a new window get a new tab
        return self.browser.new_tab(None)


class Browser(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Mini Browser")
        self.resize(1200, 800)

        self.tabs = QTabWidget(tabsClosable=True, documentMode=True)
        self.tabs.tabCloseRequested.connect(self.close_tab)
        self.tabs.currentChanged.connect(self.show_url)
        self.setCentralWidget(self.tabs)

        bar = QToolBar(movable=False)
        self.addToolBar(bar)
        bar.addAction("←", lambda: self.page().back())
        bar.addAction("→", lambda: self.page().forward())
        bar.addAction("↻", lambda: self.page().reload())
        self.address = QLineEdit(placeholderText="Search or type an address")
        self.address.returnPressed.connect(self.go)
        bar.addWidget(self.address)
        bar.addAction("+", lambda: self.new_tab())

        for keys, action in (
            ("Ctrl+T", lambda: self.new_tab()),
            ("Ctrl+W", lambda: self.close_tab(self.tabs.currentIndex())),
            ("Ctrl+L", self.focus_address),
            ("Ctrl+R", lambda: self.page().reload()),
        ):
            QShortcut(QKeySequence(keys), self, action)

        self.new_tab()

    def page(self):
        return self.tabs.currentWidget()

    def new_tab(self, url=HOME):
        view = Page(self)
        view.titleChanged.connect(
            lambda title: self.tabs.setTabText(self.tabs.indexOf(view), title[:25]))
        view.urlChanged.connect(lambda _: self.show_url())
        self.tabs.setCurrentIndex(self.tabs.addTab(view, "New tab"))
        if url:
            view.load(QUrl(url))
        return view

    def close_tab(self, index):
        if self.tabs.count() == 1:
            self.close()
            return
        view = self.tabs.widget(index)
        self.tabs.removeTab(index)
        view.deleteLater()

    def show_url(self, *_):
        if self.page():
            self.address.setText(self.page().url().toString())

    def focus_address(self):
        self.address.setFocus()
        self.address.selectAll()

    def go(self):
        text = self.address.text().strip()
        if not text:
            return
        is_address = " " not in text and ("." in text or "://" in text
                                          or text.startswith("localhost"))
        url = QUrl.fromUserInput(text) if is_address else QUrl(
            f"{HOME}/?q={quote_plus(text)}")
        self.page().load(url)


app = QApplication(sys.argv)
window = Browser()
window.show()
sys.exit(app.exec())
