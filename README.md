# Muscle Lamp

A phone-sized training guide. Pick a day, tap through your sets, holds and rests, and watch a looping 3D clip of each exercise with the muscles that do the work in red and the helpers in amber. No account, no ads, no tracking, and nothing is sent anywhere.

**[Try it in your browser](https://eurokiwiboy.github.io/muscle-lamp/)**

<img src="docs/demo.gif" width="360" alt="Muscle Lamp in use: the day's sessions, then a set of band rows with a looping 3D figure whose working back muscles are red, then the rest countdown.">

It is an early test version. The exercise form has not been checked by a coach or physiotherapist. It is not medical advice. Check with a doctor before you start a new exercise plan.

![Three screens side by side: the day's session list, a set with its 3D clip and muscle list, and the rest timer.](docs/screens.png)

## Run it

```bash
python3 -m http.server 4392 --directory web
```

Then open <http://localhost:4392/>. The iPhone app is in [ios/](ios/README.md).

## Use your own plan

The sample plan is invented and always starts this week. Open **Your plan** on the day screen to load your own; [PLAN.md](PLAN.md) explains the format. You can also swap some exercises for an easier or harder one mid-session, and your history stays on your phone.

## Feedback

Comment on the video that brought you here, or open an issue. Please say which phone you used, what you tapped and what happened.

## Licences

| What | Licence |
| --- | --- |
| Code written for this project | [MPL-2.0](LICENSE) |
| 3D model, rendered clips, posters, app icon and the images in `docs/` | CC BY-SA 4.0, see [MODEL-LICENCE.txt](web/MODEL-LICENCE.txt) |
| three.js r149 | MIT, see [web/vendor/three/LICENSE](web/vendor/three/LICENSE) |

The model comes from [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy), based on BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Z-Anatomy's own licence note says an app made to read its model must share its code. If you reuse the model, read their terms: copies shared from 2027 are non-commercial.

Rebuilding the clips needs Blender and the Z-Anatomy source file (`Z-Anatomy/Startup.blend`, from the repository above), which is not included here. See `web/tools/make_clips.sh`.
