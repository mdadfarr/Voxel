# Voxel

**Turn the LEGO sets you own into something new.**
Say what you want. Voxel designs it with only your pieces, then writes the manual.

![Voxel's start page: a box to type what you want, next to a brick house, guitar and skull](docs/images/landing.png)

## Get it running

You need [Git](https://git-scm.com), [Python 3.11 or newer](https://www.python.org/downloads/), and a Mac (Apple Silicon), Windows or Linux computer.

**1. Install Voxel**

```bash
git clone https://github.com/mdadfarr/Voxel
cd Voxel
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
```

**2. Download the LEGO part shapes** (free, from LDraw)

```bash
curl -L https://library.ldraw.org/library/updates/complete.zip -o /tmp/ldraw.zip
unzip -q /tmp/ldraw.zip -d ~
```

**3. Add a Rebrickable key** so Voxel can look up your sets. It is free: make an account, then get the key from [your settings](https://rebrickable.com/api/).

```bash
echo "REBRICKABLE_API_KEY=your_key" > .env
```

**4. Start it**

```bash
python -m voxel.serve
```

Your browser opens. Add your sets, paste your [Anthropic API key](https://platform.claude.com/settings/keys), say what you want, and press **Build**.

> Paste the Anthropic key on the page only. Do not put it in `.env`: Voxel will not start. It is used for one build and never saved.

Next time, you only need `source .venv/bin/activate` and step 4.

<details>
<summary><b>On Windows</b> (PowerShell)</summary>

```powershell
git clone https://github.com/mdadfarr/Voxel
cd Voxel
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -e .
curl.exe -L https://library.ldraw.org/library/updates/complete.zip -o $env:TEMP\ldraw.zip
Expand-Archive $env:TEMP\ldraw.zip $HOME
Set-Content .env "REBRICKABLE_API_KEY=your_key"
python -m voxel.serve
```

</details>

## How it works

```mermaid
flowchart LR
    sets((Your sets)) -->|every piece inside| claude((Claude))
    ask((Your request)) --> claude
    claude -->|a design| check((Checks))
    check -->|something is wrong| claude
    check -->|it can be built| steps((Steps))
    steps --> manual((Manual))
```

1. **Your sets:** Voxel gets the list of every piece in them.
2. **Claude:** designs the model with that list.
3. **Checks:** code makes sure the design uses only your pieces and that every piece connects. If not, Claude fixes it.
4. **Steps:** code, not AI, puts the pieces in an order you can build, a few at a time.
5. **Manual:** you follow it in 3D.

![Step 6 of a manual: the pieces you need on the left, the model on the right with new pieces in color](docs/images/manual.png)

## What it costs

You pay Anthropic for each build. You set the limit, and Voxel stops around it. These are real runs that asked for a guitar:

![Three guitars: a simple one by Haiku, a taller one by Sonnet, a detailed one by Opus](docs/images/models.png)

| Model | Cost | Time | Good for |
|---|---|---|---|
| Haiku | $0.03 to $0.65 | 2 to 17 min | Cheap tests |
| Sonnet | $2.13 (one run) | 15 min | Not tested enough yet |
| **Opus** | $0.63 to $2.24 | 2 to 12 min | **Builds you would keep** |

## More

- [Voxel in detail](docs/details.md): the command line, every setting, how each part works
- [A sample printed manual](docs/guitar-stand-instructions-sample.pdf)
- Voxel is built on [BrickWright](https://github.com/AvaLovelace1/brickwright)

LEGO is a trademark of the LEGO Group, which does not sponsor, authorize or endorse Voxel.
