"""IMSLP composer categories the catalog draws from (exact category names, "Surname, Given")."""

ORGAN_COMPOSERS = [
    # Renaissance / early Baroque
    "Cabezón, Antonio de", "Cavazzoni, Girolamo", "Merulo, Claudio", "Gabrieli, Andrea", "Bull, John",
    "Byrd, William", "Gibbons, Orlando", "Sweelinck, Jan Pieterszoon", "Scheidt, Samuel", "Titelouze, Jean",
    "Frescobaldi, Girolamo", "Correa de Arauxo, Francisco", "Aguilera de Heredia, Sebastián",
    "Scheidemann, Heinrich", "Froberger, Johann Jacob", "Weckmann, Matthias", "Tunder, Franz",
    # Baroque
    "Cabanilles, Juan Bautista José", "Kerll, Johann Caspar", "Reincken, Johann Adam", "Buxtehude, Dietrich",
    "Pachelbel, Johann", "Muffat, Georg", "Bruhns, Nicolaus", "Böhm, Georg", "Lübeck, Vincent",
    "Zachow, Friedrich Wilhelm", "Walther, Johann Gottfried", "Bach, Johann Sebastian", "Krebs, Johann Ludwig",
    "Handel, George Frideric", "Zipoli, Domenico", "Pasquini, Bernardo", "Purcell, Henry", "Blow, John",
    "Stanley, John", "Boyce, William", "Grigny, Nicolas de", "Couperin, François", "Marchand, Louis",
    "Clérambault, Louis-Nicolas", "Dandrieu, Jean-François", "Daquin, Louis-Claude", "Lebègue, Nicolas",
    "Seger, Josef Ferdinand Norbert", "Černohorský, Bohuslav Matěj", "Soler, Antonio",
    # Classical
    "Bach, Carl Philipp Emanuel", "Mozart, Wolfgang Amadeus", "Haydn, Joseph", "Beethoven, Ludwig van",
    "Rinck, Johann Christian Heinrich", "Wesley, Samuel", "Davide da Bergamo",
    # Romantic
    "Mendelssohn, Felix", "Hensel, Fanny", "Schumann, Robert", "Liszt, Franz", "Brahms, Johannes",
    "Franck, César", "Lemmens, Jacques-Nicolas", "Lefébure-Wély, Louis James Alfred",
    "Boëly, Alexandre-Pierre-François", "Hesse, Adolf Friedrich", "Ritter, August Gottfried",
    "Töpfer, Johann Gottlob", "Thiele, Ludwig", "Reubke, Julius", "Merkel, Gustav Adolf", "Brosig, Moritz",
    "Rheinberger, Josef Gabriel", "Piutti, Carl", "Herzogenberg, Heinrich von", "Gade, Niels",
    "Guilmant, Alexandre", "Widor, Charles-Marie", "Gigout, Eugène", "Saint-Saëns, Camille",
    "Dubois, Théodore", "Chauvet, Alexis", "Mailly, Alphonse", "Grison, Jules", "Renaud, Albert",
    "Boëllmann, Léon", "Wesley, Samuel Sebastian", "Smart, Henry", "Stirling, Elizabeth",
    "Wolstenholme, William", "Elgar, Edward", "Parry, Hubert", "Stanford, Charles Villiers",
    "Bossi, Marco Enrico", "Andrée, Elfrida", "Smyth, Ethel",
    # Early 20th century (composers who died before 1956: public domain in the EU)
    "Reger, Max", "Karg-Elert, Sigfrid", "Vierne, Louis", "Tournemire, Charles", "Bonnet, Joseph",
    "Jongen, Joseph", "Lindberg, Oskar", "Alain, Jehan", "Ropartz, Guy", "Nielsen, Carl",
    "Glazunov, Aleksandr", "Nowowiejski, Feliks", "Surzyński, Mieczysław", "Beach, Amy Marcy Cheney",
    "Lemare, Edwin Henry", "Hollins, Alfred", "Whitlock, Percy",
]

TRANSCRIPTION_COMPOSERS = [
    "Clarke, Jeremiah", "Corelli, Arcangelo", "Vivaldi, Antonio", "Charpentier, Marc-Antoine",
    "Mouret, Jean-Joseph", "Rameau, Jean-Philippe", "Scarlatti, Domenico", "Gabrieli, Giovanni",
    "Susato, Tielman", "Monteverdi, Claudio", "Allegri, Gregorio", "Tallis, Thomas",
    "Victoria, Tomás Luis de", "Palestrina, Giovanni Pierluigi da", "Schubert, Franz", "Chopin, Frédéric",
    "Alkan, Charles-Valentin", "Wagner, Richard", "Bruckner, Anton", "Fauré, Gabriel", "Gounod, Charles",
    "Massenet, Jules", "Mascagni, Pietro", "Grieg, Edvard", "Tchaikovsky, Pyotr", "Mussorgsky, Modest",
    "Rachmaninoff, Sergei", "Debussy, Claude", "Satie, Erik", "Ravel, Maurice", "Holst, Gustav",
    "Bartók, Béla", "Erkel, Ferenc", "Boccherini, Luigi", "Marcello, Alessandro",
]

ALL = list(dict.fromkeys(ORGAN_COMPOSERS + TRANSCRIPTION_COMPOSERS))
