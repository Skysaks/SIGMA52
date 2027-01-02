// SIGMA 52 pour Mac : la page autonome dans une vraie application, sans réseau.
// Trois choses que le navigateur ne sait pas faire : lire tout seul les nouvelles mains après une session, sauvegarder dans un fichier,
// et se fermer entièrement dès qu'un logiciel de poker s'ouvre (les rooms interdisent ce type d'outil à côté de leur client).
import Cocoa
import UniformTypeIdentifiers
import WebKit

let arguments = CommandLine.arguments
let essai: URL? = arguments.firstIndex(of: "--test").flatMap { $0 + 1 < arguments.count ? URL(fileURLWithPath: arguments[$0 + 1]) : nil }
let fm = FileManager.default
let support: URL = {
    let d = essai?.appendingPathComponent("support") ?? fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("SIGMA 52")
    try? fm.createDirectory(at: d, withIntermediateDirectories: true)
    return d
}()
let sauvegardes: URL = { let d = support.appendingPathComponent("Sauvegardes"); try? fm.createDirectory(at: d, withIntermediateDirectories: true); return d }()
let contenuPerso = support.appendingPathComponent("contenu.html")

// MARK: - Logiciels de poker

enum Poker {
    static let noms = ["winamax", "pokerstars", "ggpoker", "pokerok", "natural8", "partypoker", "888poker", "betclic poker", "pmu poker", "unibet poker", "bwin poker", "wpt global", "coinpoker", "americas cardroom", "blackchippoker", "ignition poker", "clubgg", "pokerbros", "ipoker", "redstar poker"]
    static func est(_ a: NSRunningApplication) -> Bool {
        // Seulement une vraie application à l'écran : un programme de mise à jour resté en tâche de fond ne compte pas.
        if a.processIdentifier == ProcessInfo.processInfo.processIdentifier || a.activationPolicy != .regular { return false }
        let s = ((a.localizedName ?? "") + " " + (a.bundleIdentifier ?? "") + " " + (a.bundleURL?.lastPathComponent ?? "")).lowercased()
        return noms.contains { s.contains($0) || s.contains($0.replacingOccurrences(of: " ", with: "")) }
    }
    static var ouvert: NSRunningApplication? { NSWorkspace.shared.runningApplications.first(where: est) }
}

// MARK: - Historiques de mains

final class Historiques {
    private let cle = "lus", cleDossiers = "dossiers"
    private let prefs = UserDefaults.standard
    var choisis: [String] { get { prefs.stringArray(forKey: cleDossiers) ?? [] } set { prefs.set(newValue, forKey: cleDossiers) } }

    // Dossiers des rooms, cherchés là où elles les rangent ; le joueur peut en ajouter.
    func dossiers() -> [URL] {
        var out = essai == nil ? choisis.map { URL(fileURLWithPath: $0) } : []
        let base = essai?.appendingPathComponent("historiques") ?? fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        for n in (try? fm.contentsOfDirectory(atPath: base.path)) ?? [] {
            let l = n.lowercased()
            guard l.hasPrefix("wam.") || l.contains("winamax") || l.contains("pokerstars") else { continue }
            chercher(base.appendingPathComponent(n), 0, &out)
        }
        let doc = fm.homeDirectoryForCurrentUser.appendingPathComponent("Documents/Winamax Poker/accounts")
        if essai == nil && fm.fileExists(atPath: doc.path) { chercher(doc, 0, &out) }
        return Array(Set(out.map { $0.standardizedFileURL })).sorted { $0.path < $1.path }
    }
    private func chercher(_ d: URL, _ niveau: Int, _ out: inout [URL]) {
        if niveau > 6 { return }
        for e in (try? fm.contentsOfDirectory(at: d, includingPropertiesForKeys: [.isDirectoryKey], options: [])) ?? [] {
            guard (try? e.resourceValues(forKeys: [.isDirectoryKey]))?.isDirectory == true else { continue }
            if ["history", "handhistory"].contains(e.lastPathComponent.lowercased()) { out.append(e) } else { chercher(e, niveau + 1, &out) }
        }
    }
    // Texte ajouté depuis la dernière lecture. Première fois : trente jours et 4 Mo au plus, du plus récent au plus ancien.
    func nouveau() -> (texte: String, lus: [String: Int]) {
        var lus = (prefs.dictionary(forKey: cle) as? [String: Int]) ?? [:]
        let premier = lus.isEmpty, limite = Date().addingTimeInterval(-30 * 86400)
        var fichiers: [(URL, Int, Date)] = []
        for d in dossiers() {
            guard let en = fm.enumerator(at: d, includingPropertiesForKeys: [.fileSizeKey, .contentModificationDateKey]) else { continue }
            for case let u as URL in en where u.pathExtension.lowercased() == "txt" && !u.lastPathComponent.lowercased().contains("summary") {
                guard let v = try? u.resourceValues(forKeys: [.fileSizeKey, .contentModificationDateKey]) else { continue }
                fichiers.append((u, v.fileSize ?? 0, v.contentModificationDate ?? .distantPast))
            }
        }
        fichiers.sort { $0.2 > $1.2 }
        var morceaux: [String] = [], reste = 4_000_000
        for (u, taille, date) in fichiers {
            let debut = lus[u.path] ?? 0
            if taille == debut { continue }
            if (premier && date < limite) || reste <= 0 { lus[u.path] = taille; continue }
            guard let f = try? FileHandle(forReadingFrom: u) else { continue }
            defer { try? f.close() }
            if taille > debut { try? f.seek(toOffset: UInt64(debut)) }
            let data = f.readDataToEndOfFile()
            if let s = Self.texte(data) { morceaux.append(s); reste -= data.count }
            lus[u.path] = taille
        }
        return (morceaux.reversed().joined(separator: "\n\n\n"), lus)
    }
    static func texte(_ d: Data) -> String? {
        if d.starts(with: [0xFF, 0xFE]) || d.starts(with: [0xFE, 0xFF]) { return String(data: d, encoding: .utf16) }
        return String(data: d, encoding: .utf8) ?? String(data: d, encoding: .isoLatin1)
    }
    func marquer(_ lus: [String: Int]) { prefs.set(lus, forKey: cle) }
    func oublier() { prefs.removeObject(forKey: cle) }
}

// MARK: - Page servie sans réseau

final class Page: NSObject, WKURLSchemeHandler {
    static let adresse = URL(string: "sigma52://app/index.html")!
    static let regles = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; worker-src blob:; connect-src data: blob:; base-uri 'none'; form-action 'none'"
    func webView(_ webView: WKWebView, start tache: WKURLSchemeTask) {
        let origine = Bundle.main.url(forResource: "index", withExtension: "html")
        guard tache.request.url?.path == "/index.html", let data = (try? Data(contentsOf: contenuPerso)) ?? origine.flatMap({ try? Data(contentsOf: $0) }) else {
            tache.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let r = HTTPURLResponse(url: tache.request.url!, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/html; charset=utf-8", "Content-Length": "\(data.count)", "Content-Security-Policy": Page.regles, "Cache-Control": "no-store"])!
        tache.didReceive(r); tache.didReceive(data); tache.didFinish()
    }
    func webView(_ webView: WKWebView, stop tache: WKURLSchemeTask) {}
}

// MARK: - Application

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
    var fenetre: NSWindow!
    var web: WKWebView!
    let historiques = Historiques()
    var pret = false, dernier = Date.distantPast, enCours = false
    var destinations: [ObjectIdentifier: URL] = [:]
    var attente: [String] = []

    func applicationDidFinishLaunching(_ n: Notification) {
        if let p = Poker.ouvert { refuser(p); return }
        let nc = NSWorkspace.shared.notificationCenter
        nc.addObserver(forName: NSWorkspace.didLaunchApplicationNotification, object: nil, queue: .main) { n in
            if let a = n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication, Poker.est(a) { NSApp.terminate(nil) }
        }
        Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { _ in if Poker.ouvert != nil { NSApp.terminate(nil) } }
        menus()
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(Page(), forURLScheme: "sigma52")
        c.userContentController.add(self, name: "sigma")
        c.defaultWebpagePreferences.allowsContentJavaScript = true
        if let j = derniereSauvegarde() {
            // Stockage web vide (nouveau Mac, nettoyage) : on repart de la dernière sauvegarde.
            let js = "(()=>{try{if(Object.keys(localStorage).some(k=>k.startsWith('sigma52.')))return;const j=\(j);for(const[k,v]of Object.entries(j.data))localStorage.setItem(k,v)}catch(e){}})()"
            c.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self; web.uiDelegate = self
        web.allowsMagnification = true
        fenetre = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 860), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        fenetre.title = "SIGMA 52"; fenetre.titleVisibility = .hidden; fenetre.titlebarAppearsTransparent = true
        fenetre.minSize = NSSize(width: 390, height: 560); fenetre.contentView = web; fenetre.isReleasedWhenClosed = false
        fenetre.center(); fenetre.setFrameAutosaveName("principale")
        fenetre.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
        web.load(URLRequest(url: Page.adresse))
        if essai != nil { Essai.lancer(self) }
    }
    func refuser(_ p: NSRunningApplication) {
        let nom = p.localizedName ?? "Un logiciel de poker"
        if let t = essai { try? "refus : \(nom)".write(to: t.appendingPathComponent("refus.txt"), atomically: true, encoding: .utf8); exit(3) }
        NSApp.activate(ignoringOtherApps: true)
        alerte("\(nom) est ouvert", "SIGMA 52 ne s'ouvre jamais à côté d'un logiciel de poker : les rooms l'interdisent et peuvent fermer ton compte. Termine ta session, quitte \(nom), puis reviens. Tes nouvelles mains seront lues à l'ouverture.")
        NSApp.terminate(nil)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }
    func applicationDidBecomeActive(_ n: Notification) { if pret && essai == nil && Date().timeIntervalSince(dernier) > 60 { chercherMains(nil) } }
    func application(_ s: NSApplication, open urls: [URL]) { importer(urls) }

    // MARK: Messages de la page
    func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let d = m.body as? [String: Any], let t = d["t"] as? String else { return }
        switch t {
        case "ready": pret = true; attente.forEach { appeler($0) }; attente = []; if essai == nil { chercherMains(nil) }
        case "backup": if let j = d["json"] as? String { sauver(j) }
        case "print": imprimer(nil)
        case "theme":
            if let r = d["r"] as? Double, let g = d["g"] as? Double, let b = d["b"] as? Double {
                fenetre.backgroundColor = NSColor(srgbRed: r / 255, green: g / 255, blue: b / 255, alpha: 1)
                fenetre.appearance = NSAppearance(named: r + g + b < 380 ? .darkAqua : .aqua)
            }
        default: break
        }
    }
    func appeler(_ js: String) { if pret { web.evaluateJavaScript(js, completionHandler: nil) } else { attente.append(js) } }

    // MARK: Sauvegardes : une par jour, trente gardées
    func sauver(_ j: String) {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        try? j.write(to: sauvegardes.appendingPathComponent("sigma52-\(f.string(from: Date())).json"), atomically: true, encoding: .utf8)
        for u in listeSauvegardes().dropLast(30) { try? fm.removeItem(at: u) }
    }
    func listeSauvegardes() -> [URL] { ((try? fm.contentsOfDirectory(at: sauvegardes, includingPropertiesForKeys: nil)) ?? []).filter { $0.lastPathComponent.hasPrefix("sigma52-") && $0.pathExtension == "json" }.sorted { $0.lastPathComponent < $1.lastPathComponent } }
    func derniereSauvegarde() -> String? {
        for u in listeSauvegardes().reversed() {
            if let d = try? Data(contentsOf: u), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], o["app"] as? String == "SIGMA 52", o["data"] is [String: Any],
               let propre = try? JSONSerialization.data(withJSONObject: o), let s = String(data: propre, encoding: .utf8) { return s.replacingOccurrences(of: "\u{2028}", with: " ").replacingOccurrences(of: "\u{2029}", with: " ") }
        }
        return nil
    }

    // MARK: Mains
    @objc func chercherMains(_ s: Any?) {
        guard pret, !enCours, Poker.ouvert == nil else { return }
        enCours = true; dernier = Date(); let demande = s != nil
        DispatchQueue.global(qos: .userInitiated).async {
            let n = self.historiques.nouveau(), trouves = demande ? self.historiques.dossiers().count : 1
            DispatchQueue.main.async {
                guard !n.texte.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                    self.enCours = false; self.historiques.marquer(n.lus)
                    if demande { trouves == 0 ? self.choisirDossier(nil) : self.alerte("Aucune nouvelle main", "Tout ce que ta room a enregistré est déjà dans SIGMA 52. Si ce n'est pas normal, vérifie dans la room que l'enregistrement des historiques est activé.") }
                    return
                }
                self.envoyer(n.texte) { _ in self.historiques.marquer(n.lus); self.enCours = false }
            }
        }
    }
    func envoyer(_ texte: String, _ fin: @escaping (Bool) -> Void) {
        web.callAsyncJavaScript("return window.S52Mac.importText(t)", arguments: ["t": texte], in: nil, in: .page) { r in
            if case .success(let v) = r { fin((v as? Bool) ?? false) } else { fin(false) }
        }
    }
    func importer(_ urls: [URL]) {
        let t = urls.filter { $0.pathExtension.lowercased() == "txt" }.compactMap { (try? Data(contentsOf: $0)).flatMap(Historiques.texte) }.joined(separator: "\n\n\n")
        guard !t.isEmpty else { return }
        if pret { envoyer(t) { _ in } } else { DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.importer(urls) } }
    }
    @objc func ouvrirMains(_ s: Any?) {
        let p = NSOpenPanel(); p.allowsMultipleSelection = true; p.allowedContentTypes = [.plainText]; p.message = "Choisis les fichiers d'historique de ta session."
        if p.runModal() == .OK { importer(p.urls) }
    }
    @objc func choisirDossier(_ s: Any?) {
        let p = NSOpenPanel(); p.canChooseDirectories = true; p.canChooseFiles = false; p.allowsMultipleSelection = true; p.prompt = "Utiliser"
        p.message = "Choisis le dossier où ta room enregistre tes mains. SIGMA 52 y lira les nouvelles à chaque ouverture."
        if p.runModal() == .OK { historiques.choisis = Array(Set(historiques.choisis + p.urls.map { $0.path })); chercherMains(nil) }
    }

    // MARK: Données et contenu
    @objc func exporter(_ s: Any?) {
        web.evaluateJavaScript("S52Mac.dump()") { r, _ in
            guard let j = r as? String else { return }
            let p = NSSavePanel(); p.nameFieldStringValue = "sigma52-sauvegarde.json"; p.allowedContentTypes = [.json]
            if p.runModal() == .OK, let u = p.url { try? j.write(to: u, atomically: true, encoding: .utf8) }
        }
    }
    @objc func restaurer(_ s: Any?) {
        let p = NSOpenPanel(); p.allowedContentTypes = [.json]; p.message = "Choisis une sauvegarde SIGMA 52 : elle remplace la progression de cette application."
        guard p.runModal() == .OK, let u = p.url, let j = try? String(contentsOf: u, encoding: .utf8) else { return }
        web.callAsyncJavaScript("return window.S52Mac.restore(j)", arguments: ["j": j], in: nil, in: .page) { r in
            if case .failure = r { self.alerte("Sauvegarde illisible", "Ce fichier n'est pas une sauvegarde SIGMA 52.") }
        }
    }
    @objc func reunir(_ s: Any?) {
        let p = NSOpenPanel(); p.allowedContentTypes = [.json]; p.message = "Choisis la sauvegarde d'un autre appareil : elle s'ajoute à ta progression, rien n'est écrasé."
        guard p.runModal() == .OK, let u = p.url, let j = try? String(contentsOf: u, encoding: .utf8) else { return }
        web.callAsyncJavaScript("return window.S52Mac.fuse(j)", arguments: ["j": j], in: nil, in: .page) { r in
            if case .success(let v) = r, let t = v as? String { self.alerte("Tes appareils", t) } else { self.alerte("Sauvegarde illisible", "Ce fichier n'est pas une sauvegarde SIGMA 52.") }
        }
    }
    @objc func voirSauvegardes(_ s: Any?) { NSWorkspace.shared.open(sauvegardes) }
    @objc func majContenu(_ s: Any?) {
        let p = NSOpenPanel(); p.allowedContentTypes = [.html]; p.message = "Choisis un fichier SIGMA52-hors-ligne.html plus récent."
        guard p.runModal() == .OK, let u = p.url, let d = try? Data(contentsOf: u) else { return }
        guard d.count > 1_000_000, d.range(of: Data("window.__S52".utf8)) != nil, d.range(of: Data("S52Mac".utf8)) != nil else { alerte("Fichier non reconnu", "Il faut le fichier SIGMA52-hors-ligne.html, version 32 ou plus récente."); return }
        try? d.write(to: contenuPerso, options: .atomic); pret = false; web.load(URLRequest(url: Page.adresse))
    }
    @objc func contenuOrigine(_ s: Any?) { try? fm.removeItem(at: contenuPerso); pret = false; web.load(URLRequest(url: Page.adresse)) }
    @objc func imprimer(_ s: Any?) {
        let i = NSPrintInfo.shared; i.horizontalPagination = .fit; i.isHorizontallyCentered = true
        let o = web.printOperation(with: i); o.view?.frame = NSRect(x: 0, y: 0, width: 800, height: 1100); o.runModal(for: fenetre, delegate: nil, didRun: nil, contextInfo: nil)
    }
    @objc func seance(_ s: NSMenuItem) { if let a = s.representedObject as? String { appeler("S52Mac.act(\(a))") } }
    @objc func plusGrand(_ s: Any?) { web.pageZoom = min(2, web.pageZoom + 0.1) }
    @objc func plusPetit(_ s: Any?) { web.pageZoom = max(0.7, web.pageZoom - 0.1) }
    @objc func tailleNormale(_ s: Any?) { web.pageZoom = 1 }
    func alerte(_ t: String, _ d: String) { let a = NSAlert(); a.messageText = t; a.informativeText = d; a.runModal() }

    // MARK: Navigation, fichiers, dialogues
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if a.shouldPerformDownload { decisionHandler(.download); return }
        guard let u = a.request.url else { decisionHandler(.cancel); return }
        if u.scheme == "sigma52" || u.scheme == "about" || u.scheme == "blob" { decisionHandler(.allow); return }
        if a.navigationType == .linkActivated, ["https", "http", "mailto"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) }
        decisionHandler(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, ["https", "http"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) }
        return nil
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { pret = false; w.load(URLRequest(url: Page.adresse)) }
    func webView(_ w: WKWebView, navigationAction: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename n: String, completionHandler: @escaping (URL?) -> Void) {
        if let t = essai { completionHandler(t.appendingPathComponent(n)); return }
        let p = NSSavePanel(); p.nameFieldStringValue = n
        guard p.runModal() == .OK, let u = p.url else { completionHandler(nil); return }
        try? fm.removeItem(at: u); completionHandler(u)
    }
    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let o = NSOpenPanel(); o.allowsMultipleSelection = p.allowsMultipleSelection; o.canChooseDirectories = p.allowsDirectories
        o.begin { completionHandler($0 == .OK ? o.urls : nil) }
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping () -> Void) { alerte("SIGMA 52", m); completionHandler() }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = m; a.addButton(withTitle: "Continuer"); a.addButton(withTitle: "Annuler"); completionHandler(a.runModal() == .alertFirstButtonReturn)
    }

    // MARK: Menus
    func menus() {
        let barre = NSMenu()
        func menu(_ t: String, _ L: [NSMenuItem]) -> NSMenu { let i = NSMenuItem(), m = NSMenu(title: t); L.forEach { m.addItem($0) }; i.submenu = m; barre.addItem(i); return m }
        func e(_ t: String, _ a: Selector?, _ k: String = "", _ mod: NSEvent.ModifierFlags = .command, _ obj: String? = nil, cible: Bool = true) -> NSMenuItem { let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.keyEquivalentModifierMask = mod; i.representedObject = obj; if cible { i.target = self }; return i }
        func sys(_ t: String, _ a: Selector, _ k: String = "", _ mod: NSEvent.ModifierFlags = .command) -> NSMenuItem { e(t, a, k, mod, cible: false) }
        let s = #selector(seance(_:)), sep = { NSMenuItem.separator() }
        _ = menu("SIGMA 52", [sys("À propos de SIGMA 52", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), sep(), sys("Masquer SIGMA 52", #selector(NSApplication.hide(_:)), "h"), sys("Masquer les autres", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), sep(), sys("Quitter SIGMA 52", #selector(NSApplication.terminate(_:)), "q")])
        _ = menu("Fichier", [e("Chercher mes nouvelles mains", #selector(chercherMains(_:)), "r"), e("Importer des mains…", #selector(ouvrirMains(_:)), "o"), e("Dossier des historiques…", #selector(choisirDossier(_:))), sep(), e("Exporter une sauvegarde…", #selector(exporter(_:)), "s"), e("Réunir avec un autre appareil…", #selector(reunir(_:))), e("Reprendre une sauvegarde…", #selector(restaurer(_:))), e("Voir les sauvegardes", #selector(voirSauvegardes(_:))), sep(), e("Mettre à jour le contenu…", #selector(majContenu(_:))), e("Revenir au contenu d'origine", #selector(contenuOrigine(_:))), sep(), e("Imprimer…", #selector(imprimer(_:)), "p"), sys("Fermer", #selector(NSWindow.performClose(_:)), "w")])
        _ = menu("Édition", [sys("Annuler", Selector(("undo:")), "z"), sys("Rétablir", Selector(("redo:")), "z", [.command, .shift]), sep(), sys("Couper", #selector(NSText.cut(_:)), "x"), sys("Copier", #selector(NSText.copy(_:)), "c"), sys("Coller", #selector(NSText.paste(_:)), "v"), sys("Tout sélectionner", #selector(NSText.selectAll(_:)), "a")])
        _ = menu("Séance", [e("Je vais jouer", s, "j", .command, "'sgo'"), e("Raconter une main", s, "n", .command, "'srecit'"), e("Mes mains", s, "l", .command, "'slist'"), sep(), e("Séance du jour", s, "\r", .command, "'jgo'"), e("Suite du chemin", s, "\r", [.command, .shift], "'suite'"), sep(), e("Jouer à la table", s, "t", .command, "'cashquick'"), e("Dans le coup", s, "1", .command, "'lcoup'"), e("Motifs éclair", s, "2", .command, "'lflash',{p:'cartes'}"), e("Habitudes de jeu", s, "3", .command, "'lflash',{p:'habits'}"), e("Session blanche", s, "4", .command, "'vsess'"), e("Trois minutes", s, "5", .command, "'vblitz'"), sep(), e("Débrief", s, "d", .command, "'pdeb'"), e("Rejouer mes mains", s, "6", .command, "'prev'"), e("Mes adversaires", s, "7", .command, "'pclones'"), sep(), e("Accueil", s, "0", [.command, .shift], "'vclose'")])
        _ = menu("Présentation", [e("Agrandir", #selector(plusGrand(_:)), "+"), e("Réduire", #selector(plusPetit(_:)), "-"), e("Taille normale", #selector(tailleNormale(_:)), "0"), sep(), sys("Plein écran", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        NSApp.windowsMenu = menu("Fenêtre", [sys("Placer dans le Dock", #selector(NSWindow.performMiniaturize(_:)), "m"), sys("Réduire/agrandir", #selector(NSWindow.performZoom(_:)))])
        NSApp.mainMenu = barre
    }
}

// MARK: - Essai automatique (lancé par GitHub sur un vrai Mac : --test <dossier>)

enum Essai {
    static func lancer(_ app: App) {
        Task { @MainActor in
            let t = essai!; var r: [String: Any] = [:]
            func js(_ s: String) async -> Any? { do { return try await app.web.callAsyncJavaScript(s, arguments: [:], in: nil, contentWorld: .page) } catch { return "ERREUR \(error.localizedDescription)" } }
            func pause(_ s: Double) async { try? await Task.sleep(nanoseconds: UInt64(s * 1e9)) }
            func photo(_ n: String) async { await pause(0.6); if let i = try? await app.web.takeSnapshot(configuration: nil), let d = i.tiffRepresentation, let b = NSBitmapImageRep(data: d) { try? b.representation(using: .png, properties: [:])?.write(to: t.appendingPathComponent(n + ".png")) } }
            for _ in 0..<60 where !app.pret { await pause(0.5) }
            r["pret"] = app.pret
            if arguments.contains("--reprise") { let n = await js("return __S52.parties.M.deb?.hands"); try? "\(n ?? "rien")".write(to: t.appendingPathComponent("reprise.txt"), atomically: true, encoding: .utf8); NSApp.terminate(nil); return }
            _ = await js("window.__err=[];addEventListener('error',e=>__err.push(e.message));addEventListener('unhandledrejection',e=>__err.push(String(e.reason)))")
            r["ua"] = await js("return navigator.userAgent"); r["accueil"] = await js("return document.querySelector('.vhome h1')?.textContent"); r["reseau"] = await js("try{await fetch('https://example.com');return 'ouvert'}catch(e){return 'fermé'}")
            await photo("1-accueil")
            // Mains simulées, posées comme le ferait une room, puis lues par l'application.
            let h = await js("const T=TableSim,b=new T.Table({lineup:['station','station','reg','maniaque','nit'],random:Engine.rng(4)});for(let i=0;i<300;i++){b.newHand();let k=0;while(!b.done&&k++<300){b.runBots();if(!b.done)b.autoHero('station')}}return b.exportHH()") as? String ?? ""
            let d = t.appendingPathComponent("historiques/wam.0435.1/Local Store/documents/accounts/essai/history"); try? fm.createDirectory(at: d, withIntermediateDirectories: true); try? h.write(to: d.appendingPathComponent("session.txt"), atomically: true, encoding: .utf8)
            app.historiques.oublier(); app.chercherMains(nil)
            for _ in 0..<60 { await pause(0.5); if await js("return __S52.voie.ses?.mode") as? String == "debrief" { break } }
            r["debrief"] = await js("return document.querySelector('.runq')?.textContent"); r["mains"] = await js("return __S52.parties.M.deb?.hands"); await photo("2-debrief")
            app.chercherMains(nil); await pause(1.5); r["relecture"] = app.historiques.nouveau().texte.isEmpty
            _ = await js("S52Mac.act('prev')"); r["rejouer"] = await js("return document.querySelector('.runq')?.textContent"); await photo("3-rejouer")
            _ = await js("S52Mac.act('lcoup');S52Mac.act('lcoupgo')"); r["coup"] = await js("return document.querySelector('.runq')?.textContent"); await photo("4-dans-le-coup")
            _ = await js("S52Mac.act('pclones');S52Mac.act('pclonesgo')"); r["adversaires"] = await js("return __S52.voie.ses?.S?.names?.filter(Boolean).length")
            r["recit"] = await js("S52Mac.act('srecit');S52Mac.act('rcex',{i:0});S52Mac.act('rcgo');return __S52.voie.ses?.src?__S52.parties.M.list[0].ask+' '+document.querySelector('.runq')?.textContent:'rien'"); await photo("5-main-racontee")
            r["seance"] = await js("S52Mac.act('vclose');S52Mac.act('jgo');const e=document.querySelector('.jbar .cur');return e?e.textContent+' '+!!document.querySelector('.runq'):'rien'"); await photo("6-seance-du-jour"); _ = await js("S52Mac.act('vclose');return 1")
            r["table"] = await js("__S52.state.settings.felt={v:3,son:1,auto:0};S52Mac.act('cashquick');await new Promise(r=>setTimeout(r,400));const k=document.querySelectorAll('#felt .fseat').length,b=!!document.querySelector('#felt .facts button');return k+' '+b"); await photo("7-table"); _ = await js("S52Mac.act('fclose');__S52.go('jour');return 1")
            r["fusion"] = await js("return 'ajouts '+__S52.fuse(S52Mac.dump()).length")
            r["solveur"] = await js("const P=Postflop,j=PFPool.solve({board:[0,17,34],pot:6,stack:40,ranges:[P.parseWeighted('QQ+, AKs, 98s',[0,17,34]),P.parseWeighted('JJ+, AQs+',[0,17,34])],sizes:__S52.SOLVER.presetSizes('fast',0,3),maxRaises:1,sample:{turn:4,river:4}},{pct:5,maxMs:8000});await j.ready;const n=await j.node([],{});j.free();return n.t+' '+n.acts.length")
            _ = await js("__S52.ACT.dataexp()"); await pause(2); r["telechargement"] = ((try? fm.contentsOfDirectory(atPath: t.path)) ?? []).contains { $0.hasPrefix("sigma52-sauvegarde") }
            await pause(2.5); r["sauvegarde"] = app.derniereSauvegarde() != nil
            r["erreurs"] = await js("return __err")
            r["voix"] = await js("return speechSynthesis.getVoices().filter(v=>/^fr/.test(v.lang)).length")
            if let j = try? JSONSerialization.data(withJSONObject: r.mapValues { "\($0)" }, options: [.prettyPrinted, .sortedKeys]) { try? j.write(to: t.appendingPathComponent("resultat.json")) }
            if arguments.contains("--rester") { return }
            _ = await js("localStorage.clear();return 1"); await pause(1)
            NSApp.terminate(nil)
        }
    }
}

let app = NSApplication.shared
let delegue = App()
app.delegate = delegue
app.setActivationPolicy(.regular)
app.run()
