import AVFoundation
import Speech
import UIKit
import WebKit

/// Listens for a few words during a session and speaks exercise names.
/// Recognition is required to stay on the phone, so no audio is sent anywhere.
final class GuideVoice: NSObject, WKScriptMessageHandler, AVSpeechSynthesizerDelegate {
    private static let words: Set<String> = ["start", "stop", "done", "next", "pause", "resume"]

    private weak var web: WKWebView?
    private let engine = AVAudioEngine()
    private let speaker = AVSpeechSynthesizer()
    private let recogniser: SFSpeechRecognizer? = ["en-GB", "en-US"].lazy
        .compactMap { SFSpeechRecognizer(locale: Locale(identifier: $0)) }
        .first { $0.supportsOnDeviceRecognition }
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var wanted = false
    private var tapped = false   // the microphone is only touched once listening has started
    private var round = 0   // callbacks from an earlier listening round are ignored

    override init() {
        super.init()
        speaker.delegate = self
        let centre = NotificationCenter.default
        // a call, another app or unplugged headphones stops the microphone: start again afterwards
        for name in [UIApplication.didBecomeActiveNotification, AVAudioSession.interruptionNotification,
                     Notification.Name.AVAudioEngineConfigurationChange] {
            centre.addObserver(self, selector: #selector(recover), name: name, object: nil)
        }
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        web = message.webView
        if message.name == "say", let text = message.body as? String {
            say(text)
        } else if message.name == "voice", let body = message.body as? [String: Any], let on = body["on"] as? Bool {
            on ? begin() : end()
        }
    }

    // MARK: speaking

    private func say(_ text: String) {
        stopListening()   // so the phone never hears itself
        speaker.stopSpeaking(at: .immediate)
        // music dips while a name is spoken, and keeps playing
        let session = AVAudioSession.sharedInstance()
        if wanted {
            try? session.setCategory(.playAndRecord, options: [.defaultToSpeaker, .mixWithOthers, .duckOthers, .allowBluetoothA2DP])
        } else {
            try? session.setCategory(.playback, mode: .voicePrompt, options: [.mixWithOthers, .duckOthers])
        }
        try? session.setActive(true)
        speaker.speak(AVSpeechUtterance(string: text))
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async {
            guard !self.speaker.isSpeaking else { return }
            if self.wanted { self.listen() } else { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
        }
    }

    // MARK: listening

    private func begin() {
        wanted = true
        SFSpeechRecognizer.requestAuthorization { status in
            AVAudioApplication.requestRecordPermission { granted in
                DispatchQueue.main.async {
                    guard status == .authorized, granted else { return self.fail("denied") }
                    guard self.recogniser != nil else { return self.fail("unavailable") }
                    self.listen()
                }
            }
        }
    }

    private func end() {
        wanted = false
        stopListening()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func fail(_ state: String) {
        end()
        web?.evaluateJavaScript("window.guideVoiceState && guideVoiceState('\(state)')")
    }

    @objc private func recover() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            self.stopListening()
            self.listen()
        }
    }

    private func stopListening() {
        round += 1
        if tapped {
            engine.stop()
            engine.inputNode.removeTap(onBus: 0)
            tapped = false
        }
        request?.endAudio()
        task?.cancel()
        request = nil
        task = nil
    }

    private func listen() {
        guard wanted, task == nil, !speaker.isSpeaking, let recogniser, recogniser.isAvailable else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, options: [.defaultToSpeaker, .mixWithOthers, .allowBluetoothA2DP])
            try session.setActive(true)
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.requiresOnDeviceRecognition = true
            request.shouldReportPartialResults = true
            request.contextualStrings = Array(Self.words)
            // tuned for short commands, not dictation
            request.taskHint = .confirmation
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0 else { return fail("unavailable") }   // no microphone
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in request.append(buffer) }
            tapped = true
            engine.prepare()
            try engine.start()
            self.request = request
            let current = round
            task = recogniser.recognitionTask(with: request) { result, error in
                let heard = result?.bestTranscription.segments
                    .map { $0.substring.lowercased() }
                    .first { Self.words.contains($0) }
                let finished = error != nil || result?.isFinal == true
                DispatchQueue.main.async { self.heard(heard, finished: finished, in: current) }
            }
        } catch {
            stopListening()
            fail("unavailable")
        }
    }

    private func heard(_ word: String?, finished: Bool, in current: Int) {
        guard current == round else { return }
        if let word { web?.evaluateJavaScript("window.guideVoice && guideVoice('\(word)')") }
        // one command per round: start a clean one, so an old word is not read twice
        guard word != nil || finished else { return }
        stopListening()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self.listen() }
    }
}
