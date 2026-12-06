import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Catches breaches of `docs/design-system.md` that are visible in the code.
/// If one fails, fix the code. Don't add an exception.
void main() {
  final sources = Directory('lib')
      .listSync(recursive: true)
      .whereType<File>()
      .where((f) => f.path.endsWith('.dart') || f.path.endsWith('.arb'))
      .where((f) => !f.path.contains('/generated/'))
      .toList();

  void forbid(String rule, RegExp pattern, {List<String> except = const []}) {
    test(rule, () {
      final found = [
        for (final file in sources)
          if (!except.any(file.path.startsWith))
            for (final (i, line) in file.readAsLinesSync().indexed)
              if (!line.trimLeft().startsWith('//') && pattern.hasMatch(line))
                '${file.path}:${i + 1}: ${line.trim()}',
      ];
      expect(found, isEmpty, reason: found.join('\n'));
    });
  }

  const theme = ['lib/core/theme/'];

  forbid(
    'Material comes from material_ui',
    RegExp(r'package:flutter/(material|cupertino)\.dart'),
  );
  forbid('no gradients', RegExp('Gradient'));
  forbid(
    'no blur or shadows',
    RegExp('BackdropFilter|ImageFilter|BoxShadow|Shadow\\('),
  );
  // Emoji blocks: surrogate halves of U+1F000 to U+1FAFF, plus U+2600 to U+27BF.
  forbid('no emojis', RegExp('[\\uD83C-\\uD83E\\u2600-\\u27BF]'));
  forbid('no generated colour schemes', RegExp(r'fromSeed'));
  forbid(
    'colours come from the theme',
    RegExp(r'\bColor\(0x|\bColor\.from|\bColors\.'),
    except: theme,
  );
  forbid(
    'text styles come from the theme',
    RegExp(r'\bfontSize:|\bTextStyle\('),
    except: theme,
  );
  forbid(
    'spacing and corners come from the theme',
    RegExp(
      r'EdgeInsets(Directional)?\.\w+\([^)]*\b[1-9]|SizedBox\((height|width): [1-9]|circular\([1-9]',
    ),
    except: theme,
  );
}
