# Fabrique les documents d'exemple du compte d'essai. Tout est inventé : personne, entreprise et montants.
# Usage : python exemples/make.py
import io, os

HERE = os.path.dirname(os.path.abspath(__file__))

def pdf(name, rows):
    """rows : (y, taille, gras, [(x, texte), ...]) sur une page A4."""
    out = []
    for y, size, bold, cells in rows:
        for x, text in cells:
            t = text.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')
            out.append('BT /F%d %d Tf %d %d Td (%s) Tj ET' % (2 if bold else 1, size, x, y, t))
    stream = '\n'.join(out).encode('cp1252')
    font = lambda n: b'<< /Type /Font /Subtype /Type1 /BaseFont /' + n + b' /Encoding /WinAnsiEncoding >>'
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>',
            b'<< /Length %d >>\nstream\n' % len(stream) + stream + b'\nendstream', font(b'Helvetica'), font(b'Helvetica-Bold')]
    buf, offsets = io.BytesIO(), []
    buf.write(b'%PDF-1.4\n')
    for i, o in enumerate(objs, 1):
        offsets.append(buf.tell())
        buf.write(b'%d 0 obj\n' % i + o + b'\nendobj\n')
    xref = buf.tell()
    buf.write(b'xref\n0 %d\n0000000000 65535 f \n' % (len(objs) + 1))
    for off in offsets:
        buf.write(b'%010d 00000 n \n' % off)
    buf.write(b'trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(objs) + 1, xref))
    open(os.path.join(HERE, name), 'wb').write(buf.getvalue())

def page(lines):
    rows, y = [(815, 9, True, [(150, 'EXEMPLE — DOCUMENT FICTIF, SANS AUCUNE VALEUR')])], 785
    for line in lines:
        if line == '':
            y -= 8
            continue
        bold = isinstance(line, str) and line.isupper()
        cells = [(50, line)] if isinstance(line, str) else list(zip((50, 320, 400, 480), line))
        rows.append((y, 10, bold, cells))
        y -= 16
    return rows

pdf('contrat.pdf', page([
    'CONTRAT DE TRAVAIL A DUREE DETERMINEE', '',
    'Entre les soussignés :', 'SARL LE COMPTOIR EXEMPLE', "12 rue de l'Exemple, 69000 LYON", 'Siret : 000 000 000 00000',
    'Représentée par Madame Dominique Modèle agissant en qualité de Gérante,', "ci-après dénommée « l'employeur »,", '',
    'Et : Camille Essai, ci-après dénommé « le salarié ».', '',
    'FONCTION', 'Le salarié est embauché en qualité de Serveur, niveau 1, échelon 2 de la', 'Convention Collective Hôtels, cafés, restaurants.', '',
    'DUREE DU CONTRAT', 'Le présent contrat prend effet le 1er octobre 2026 et prendra fin le 31 mars 2027.', '',
    "PERIODE D'ESSAI", 'Elle prend effet le 1er octobre 2026 et se terminera le 14 octobre 2026.', '',
    'LIEU DE TRAVAIL', 'Les fonctions sont exercées dans les locaux de la société situés à LYON.', '',
    'HORAIRES DE TRAVAIL', 'La durée du travail est de 39 heures hebdomadaires.', 'Horaires : 9h00 à 16h48, du lundi au vendredi.', '',
    'REMUNERATION', 'Le salarié perçoit un salaire mensuel fixé à 2134.17 euros bruts pour 169h', '(incluant les majorations pour heures supplémentaires).', '',
    'CONGES PAYES', 'Le salarié bénéficie des congés payés conformément aux dispositions en vigueur.', '',
    'AVANTAGES SOCIAUX', 'Caisse de Prévoyance (et mutuelle) :', 'MUTUELLE EXEMPLE', '',
    'Fait en double exemplaire à LYON, le 1er octobre 2026.',
]))

def fiche(name, mois, fin, hs, montant_hs, brut, cotis, net, acquis):
    pdf(name, page([
        'BULLETIN DE SALAIRE', 'Période : ' + mois, '',
        'SARL LE COMPTOIR EXEMPLE', "12 rue de l'Exemple 69000 LYON", 'Siret : 000 000 000 00000', '',
        'Salarié : Camille Essai', 'Emploi : Serveur   Statut : Employé', 'Entrée : 01/10/2026', 'Convention collective : Hôtels, cafés, restaurants', '',
        ('Eléments de paie', 'Base', 'Taux', 'Montant'),
        ('Salaire de base', '151.67', '12.5000', '1895.88'),
        ('Heures supplémentaires mensualisées 10%', '17.33', '13.7500', '238.29'),
        ('Heures supplémentaires 20%', hs, '15.0000', montant_hs),
        ('Salaire brut', '', '', brut), '',
        ('Total des cotisations et contributions', '', '', cotis), '',
        ('Net à payer avant impôt sur le revenu', '', '', net),
        ('Impôt sur le revenu prélevé à la source', '', '0.0000', '0.00'),
        ('Net payé', '', '', net), '',
        'Congés     Acquis     Pris     Solde',
        '%s     0.00     %s' % (acquis, acquis), '',
        'Net payé : %s euros' % net, 'Paiement le %s par virement' % fin,
    ]))

fiche('fiche-octobre.pdf', 'Octobre 2026', '31/10/2026', '4.00', '60.00', '2194.17', '482.72', '1711.45', '2.50')
fiche('fiche-novembre.pdf', 'Novembre 2026', '30/11/2026', '2.00', '30.00', '2164.17', '476.12', '1688.05', '5.00')
