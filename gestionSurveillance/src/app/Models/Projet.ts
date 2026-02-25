
export class Projet {
  idProjet:string;
  titre:string;
  description:string
  datelimite:Date;


    constructor(idPro: string,
        titre: string,
        description: string,
        dateLimite: Date) {
        this.idProjet = idPro;
        this.titre = titre;
        this.description = description;
        this.datelimite = dateLimite;
    }

    equals(other: Projet): boolean {
        if (!(other instanceof Projet)) {
            return false;
        }
        return this.idProjet === other.idProjet;
    }


}