import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:flutter/widgets.dart';

final _bullet = RegExp(r'^\s*[-*•]\s+');
final _numbered = RegExp(r'^\s*(\d+[.)])\s+');
final _heading = RegExp(r'^\s*#{1,6}\s+');
final _rule = RegExp(r'^\s*(-{3,}|\*{3,}|_{3,})\s*$');
final _inline = RegExp(r'\*\*([^*]+)\*\*|`([^`]+)`|\*([^*\s][^*]*)\*');

/// The light markdown the assistant writes: paragraphs, lists, headings and
/// bold. Lines across are left out; anything else shows as it is.
class ReplyText extends StatelessWidget {
  const ReplyText(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: Space.sm,
    children: [
      for (final line in text.split('\n'))
        if (line.trim().isNotEmpty && !_rule.hasMatch(line)) _line(line),
    ],
  );

  Widget _line(String line) {
    if (_bullet.firstMatch(line) case final match?) {
      return _item('•', line.substring(match.end));
    }
    if (_numbered.firstMatch(line) case final match?) {
      return _item(match[1]!, line.substring(match.end));
    }
    if (_heading.firstMatch(line) case final match?) {
      return Text.rich(
        _spans(line.substring(match.end)),
        style: AppText.button,
      );
    }
    return Text.rich(_spans(line.trim()), style: AppText.body);
  }

  Widget _item(String marker, String content) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: Space.sm,
    children: [
      Text(marker, style: AppText.body),
      Expanded(child: Text.rich(_spans(content), style: AppText.body)),
    ],
  );

  TextSpan _spans(String line) {
    final spans = <InlineSpan>[];
    var from = 0;
    for (final match in _inline.allMatches(line)) {
      if (match.start > from) {
        spans.add(TextSpan(text: line.substring(from, match.start)));
      }
      spans.add(
        match[1] == null
            ? TextSpan(text: match[2] ?? match[3])
            : TextSpan(text: match[1], style: AppText.button),
      );
      from = match.end;
    }
    if (from < line.length) spans.add(TextSpan(text: line.substring(from)));
    return TextSpan(children: spans);
  }
}
